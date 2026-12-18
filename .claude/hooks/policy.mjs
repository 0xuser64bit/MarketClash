/**
 * Deterministic guardrails for Claude Code tool calls. Pure functions only: the hook
 * entrypoints in this directory read stdin, call these, and print the decision.
 *
 * A decision is `{ decision: "deny" | "ask", reason }`, or `null` to defer to the normal
 * permission rules in .claude/settings.json. See docs/ai-environment.md.
 */

/** Matches .env, .env.local, .env.production… but not .env.example or process.env. */
const ENV_FILE =
  /(?:^|[^\w.-])\.env(?:\.(?!example(?![\w.-]))[\w.-]+)?(?![\w.-])/;
const KEY_FILE =
  /keypair[\w.-]*\.json|(?:^|[^\w.-])id\.json(?![\w.-])|\.pem(?![\w.-])/i;
const SOLANA_CONFIG = /\.config\/solana(?:\/|\b)/;

const SECRET_REASON =
  "Secrets (.env files, keypairs, ~/.config/solana) stay out of the agent's context. " +
  "Ask the user to run this themselves if it is really needed. If the command only " +
  "mentions such a file in text (a heredoc or echo writing docs), use the Write or Edit tool.";

const SOLANA_TOOL =
  /(?:^|[\s;&|(])(?:solana|solana-keygen|anchor|spl-token|surfpool)\s/;
const MAINNET = /mainnet|\s-um(?:\s|$)|--url\s+m(?:\s|$)/i;

const RISKY_GIT = [
  [/\bgit\s+reset\s+--hard\b/, "discards uncommitted work"],
  [/\bgit\s+checkout\s+(?:\S+\s+)?--\s/, "discards file changes"],
  [/\bgit\s+checkout\s+\.(?:\s|$)/, "discards file changes"],
  [/\bgit\s+restore\b(?![^;&|]*--staged)/, "discards file changes"],
  [/\bgit\s+clean\s+-\w*f/, "deletes untracked files"],
  [/\bgit\s+stash\s+(?:drop|clear)\b/, "deletes stashed work"],
  [/\bgit\s+commit\b[^;&|]*--amend\b/, "rewrites a commit"],
  [/\bgit\s+push\b[^;&|]*(?:--force|\s-f(?:\s|$))/, "rewrites remote history"],
  [/\bgit\s+branch\s+-D\b/, "deletes an unmerged branch"],
];

/** @param {string} command */
export function evaluateBashCommand(command) {
  // Commit messages are prose: only the part before `git commit` is checked for secrets
  // and mainnet targets. This is a guardrail against mistakes, not a sandbox.
  const executed = command.split(/\bgit\s+commit\b/)[0] ?? command;
  if (
    ENV_FILE.test(executed) ||
    KEY_FILE.test(executed) ||
    SOLANA_CONFIG.test(executed)
  ) {
    return { decision: "deny", reason: SECRET_REASON };
  }
  if (
    /\bgit\b[\s\S]*\bcommit\b/.test(command) &&
    /co-authored-by:/i.test(command)
  ) {
    return {
      decision: "deny",
      reason:
        "This project's commits carry no Co-Authored-By or attribution trailers.",
    };
  }
  for (const [pattern, effect] of RISKY_GIT) {
    if (pattern.test(command)) {
      return {
        decision: "ask",
        reason: `This git command ${effect}; confirm with the user.`,
      };
    }
  }
  if (SOLANA_TOOL.test(executed) && MAINNET.test(executed)) {
    return {
      decision: "ask",
      reason:
        "This targets Solana mainnet. The project works on localnet and devnet only.",
    };
  }
  return null;
}

/**
 * @param {string} relativePath POSIX path relative to the project root, or null when
 *   the file is outside the project.
 * @param {{ vendoredSkills: string[] }} context
 */
export function evaluateFileEdit(relativePath, { vendoredSkills }) {
  if (relativePath === null) return null;
  const base = relativePath.split("/").at(-1) ?? "";

  if (ENV_FILE.test(`/${base}`) || KEY_FILE.test(`/${base}`)) {
    return { decision: "deny", reason: SECRET_REASON };
  }
  if (
    relativePath.startsWith("node_modules/") ||
    relativePath.includes("/node_modules/")
  ) {
    return {
      decision: "deny",
      reason: "Dependencies are managed by pnpm, not edited.",
    };
  }
  if (
    relativePath === "pnpm-lock.yaml" ||
    relativePath === "anchor/Cargo.lock"
  ) {
    return {
      decision: "deny",
      reason:
        "Lockfiles are generated. Change the manifest and run pnpm install or cargo.",
    };
  }
  if (relativePath === "AGENTS.md") {
    return {
      decision: "deny",
      reason:
        "AGENTS.md is written by next dev. Put project guidance in CLAUDE.md.",
    };
  }
  const skill = relativePath.match(/^\.claude\/skills\/([^/]+)\//)?.[1];
  if (
    relativePath === ".claude/skills.lock.json" ||
    (skill && (vendoredSkills.includes(skill) || skill === "phaser4-core"))
  ) {
    return {
      decision: "deny",
      reason:
        "Third-party skills are read-only (ADR 0009). Update them with " +
        "`node scripts/skills.mjs vendor <name> <commit>`.",
    };
  }
  if (
    relativePath === ".claude/settings.json" ||
    relativePath.startsWith(".claude/hooks/")
  ) {
    return {
      decision: "ask",
      reason:
        "This changes the agent's own permissions or guardrails; confirm with the user.",
    };
  }
  return null;
}

/**
 * @param {string} filePath absolute path
 * @param {string} projectDir absolute path
 * @returns {string | null}
 */
export function toProjectPath(filePath, projectDir) {
  const root = projectDir.endsWith("/") ? projectDir : `${projectDir}/`;
  return filePath.startsWith(root) ? filePath.slice(root.length) : null;
}

/** Formatter for an edited file, or null when the file is not formatted on save. */
export function formatterFor(relativePath) {
  if (relativePath === null) return null;
  if (/\.(?:[cm]?[jt]sx?|json|md|css|ya?ml)$/.test(relativePath))
    return "prettier";
  if (relativePath.startsWith("anchor/") && relativePath.endsWith(".rs"))
    return "rustfmt";
  return null;
}
