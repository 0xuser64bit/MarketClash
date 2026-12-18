// @vitest-environment node
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  evaluateBashCommand,
  evaluateFileEdit,
  formatterFor,
  toProjectPath,
} from "./policy.mjs";

const decisionOf = (result) => result?.decision ?? "defer";

describe("evaluateBashCommand", () => {
  it.each([
    "cat .env",
    "cat ./.env.local",
    "grep RPC .env.production",
    "cp .env.example .env.local",
    "cat anchor/target/deploy/market_clash-keypair.json",
    "solana-keygen pubkey ~/.config/solana/id.json",
    "ls ~/.config/solana",
    "openssl rsa -in server.pem",
  ])("denies reading secrets: %s", (command) => {
    expect(decisionOf(evaluateBashCommand(command))).toBe("deny");
  });

  it.each([
    "cat .env.example",
    "git add .env.example src/env.ts",
    "grep -rn process.env src",
    "pnpm check",
    "make -C anchor check",
    'git commit -m "docs: explain .env files and id.json handling"',
    'git add docs && git commit -m "anchor docs mention mainnet"',
    "anchor keys list",
    "solana config get",
  ])("defers ordinary commands: %s", (command) => {
    expect(decisionOf(evaluateBashCommand(command))).toBe("defer");
  });

  it("denies attribution trailers in commits", () => {
    const command =
      'git commit -m "feat: x\n\nCo-Authored-By: Someone <a@b.c>"';
    expect(decisionOf(evaluateBashCommand(command))).toBe("deny");
  });

  it.each([
    "git reset --hard HEAD~1",
    "git checkout -- src/env.ts",
    "git checkout main -- src/env.ts",
    "git checkout .",
    "git restore src/env.ts",
    "git clean -fd",
    "git stash drop",
    "git commit --amend --no-edit",
    "git push --force origin main",
    "git push -f",
    "git branch -D feature",
  ])("asks before destructive git: %s", (command) => {
    expect(decisionOf(evaluateBashCommand(command))).toBe("ask");
  });

  it.each([
    "git restore --staged src/env.ts",
    "git checkout -b feature",
    "git push origin main",
  ])("defers safe git: %s", (command) => {
    expect(decisionOf(evaluateBashCommand(command))).toBe("defer");
  });

  it.each([
    "solana config set --url mainnet-beta",
    "solana balance -um",
    "anchor deploy --provider.cluster mainnet",
    "solana program deploy --url m program.so",
  ])("asks before targeting mainnet: %s", (command) => {
    expect(decisionOf(evaluateBashCommand(command))).toBe("ask");
  });

  it("does not treat mainnet text outside Solana tools as a target", () => {
    expect(decisionOf(evaluateBashCommand("grep -rn mainnet docs"))).toBe(
      "defer",
    );
  });
});

describe("evaluateFileEdit", () => {
  const context = { vendoredSkills: ["magicblock", "solana-dev"] };
  const decide = (path) => decisionOf(evaluateFileEdit(path, context));

  it.each([
    ".env",
    ".env.local",
    "anchor/target/deploy/market_clash-keypair.json",
    "node_modules/phaser/src/phaser.js",
    "pnpm-lock.yaml",
    "anchor/Cargo.lock",
    "AGENTS.md",
    ".claude/skills.lock.json",
    ".claude/skills/magicblock/SKILL.md",
    ".claude/skills/solana-dev/references/testing.md",
    ".claude/skills/phaser4-core/SKILL.md",
  ])("denies %s", (path) => {
    expect(decide(path)).toBe("deny");
  });

  it.each([".claude/settings.json", ".claude/hooks/policy.mjs"])(
    "asks before %s",
    (path) => {
      expect(decide(path)).toBe("ask");
    },
  );

  it.each([
    ".env.example",
    "src/env.ts",
    "CLAUDE.md",
    ".claude/rules/game.md",
    ".claude/skills/add-adr/SKILL.md",
    "anchor/programs/market-clash/src/lib.rs",
  ])("defers %s", (path) => {
    expect(decide(path)).toBe("defer");
  });

  it("defers files outside the project", () => {
    expect(evaluateFileEdit(null, context)).toBeNull();
  });
});

describe("path helpers", () => {
  it("resolves paths inside the project only", () => {
    expect(toProjectPath("/repo/src/env.ts", "/repo")).toBe("src/env.ts");
    expect(toProjectPath("/repo-other/x.ts", "/repo")).toBeNull();
  });

  it("picks a formatter by file type", () => {
    expect(formatterFor("src/app/page.tsx")).toBe("prettier");
    expect(formatterFor("docs/adr/README.md")).toBe("prettier");
    expect(formatterFor("anchor/programs/market-clash/src/lib.rs")).toBe(
      "rustfmt",
    );
    expect(formatterFor("anchor/Makefile")).toBeNull();
    expect(formatterFor(null)).toBeNull();
  });
});

describe("pre-tool-use entrypoint", () => {
  const projectDir = fileURLToPath(new URL("../..", import.meta.url)).replace(
    /\/$/,
    "",
  );
  const run = (payload) =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./pre-tool-use.mjs", import.meta.url))],
      {
        input: JSON.stringify({ cwd: projectDir, ...payload }),
        env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
        encoding: "utf8",
      },
    );

  it("emits a PreToolUse permission decision", () => {
    const result = run({
      tool_name: "Bash",
      tool_input: { command: "cat .env" },
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
    });
  });

  it("reads vendored skill names from the lock file", () => {
    const result = run({
      tool_name: "Edit",
      tool_input: {
        file_path: `${projectDir}/.claude/skills/web-design-guidelines/SKILL.md`,
      },
    });
    expect(
      JSON.parse(result.stdout).hookSpecificOutput.permissionDecision,
    ).toBe("deny");
  });

  it("prints nothing when it has no opinion", () => {
    const result = run({
      tool_name: "Bash",
      tool_input: { command: "pnpm check" },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });
});
