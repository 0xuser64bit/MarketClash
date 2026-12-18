#!/usr/bin/env node
// PreToolUse hook: applies policy.mjs to Bash commands and file edits.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  evaluateBashCommand,
  evaluateFileEdit,
  toProjectPath,
} from "./policy.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const toolInput = input.tool_input ?? {};

let result = null;
if (input.tool_name === "Bash") {
  result = evaluateBashCommand(String(toolInput.command ?? ""));
} else {
  const filePath = toolInput.file_path ?? toolInput.notebook_path;
  if (typeof filePath === "string") {
    const lock = JSON.parse(
      readFileSync(join(projectDir, ".claude/skills.lock.json"), "utf8"),
    );
    result = evaluateFileEdit(toProjectPath(filePath, projectDir), {
      vendoredSkills: Object.keys(lock.skills),
    });
  }
}

if (result) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: result.decision,
        permissionDecisionReason: result.reason,
      },
    }),
  );
}
