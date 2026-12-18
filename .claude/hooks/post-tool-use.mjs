#!/usr/bin/env node
// PostToolUse hook: formats the file Claude just wrote, with the project's own formatters.
// Exit 2 shows the formatter's error to Claude (usually a syntax error in the edit).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { formatterFor, toProjectPath } from "./policy.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const filePath = input.tool_input?.file_path;
const relativePath =
  typeof filePath === "string" ? toProjectPath(filePath, projectDir) : null;
const formatter = formatterFor(relativePath);

if (formatter && existsSync(filePath)) {
  const [command, args, cwd] =
    formatter === "prettier"
      ? [
          join(projectDir, "node_modules/.bin/prettier"),
          ["--write", "--ignore-unknown", "--log-level", "warn", filePath],
          projectDir,
        ]
      : [
          "rustfmt",
          ["--edition", "2021", filePath],
          join(projectDir, "anchor"),
        ];

  const run = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 20_000,
  });
  if (run.error?.code === "ENOENT") process.exit(0); // formatter not installed here
  if (run.status !== 0) {
    process.stderr.write(
      `${formatter} failed on ${relativePath}:\n${run.stderr || run.stdout}`,
    );
    process.exit(2);
  }
}
