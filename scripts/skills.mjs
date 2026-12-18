#!/usr/bin/env node
/**
 * Vendored third-party agent skills, pinned in .claude/skills.lock.json.
 *
 *   node scripts/skills.mjs verify               check vendored files match the lock
 *   node scripts/skills.mjs vendor <name>        re-install <name> at its locked ref
 *   node scripts/skills.mjs vendor <name> <sha>  install <name> at a new commit
 *
 * Vendoring copies files only; nothing from the upstream repository is executed.
 * Skills shipped inside npm packages (e.g. phaser4-core) are linked by pnpm instead
 * (see `skills` and `permissions` in pnpm-workspace.yaml) and are not listed here.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCK_PATH = join(ROOT, ".claude/skills.lock.json");
const SKILLS_DIR = join(ROOT, ".claude/skills");

const lock = JSON.parse(readFileSync(LOCK_PATH, "utf8"));
const [command, name, newRef] = process.argv.slice(2);

if (command === "verify") {
  process.exit(verify() ? 0 : 1);
} else if (command === "vendor" && name) {
  vendor(name, newRef);
} else {
  console.error("Usage: node scripts/skills.mjs verify | vendor <name> [ref]");
  process.exit(2);
}

function verify() {
  let ok = true;
  for (const [skill, entry] of Object.entries(lock.skills)) {
    const actual = hashTree(join(SKILLS_DIR, skill));
    const expected = entry.files;
    for (const file of new Set([
      ...Object.keys(expected),
      ...Object.keys(actual),
    ])) {
      if (expected[file] !== actual[file]) {
        ok = false;
        const state = !actual[file]
          ? "missing"
          : !expected[file]
            ? "unexpected"
            : "modified";
        console.error(`${skill}/${file}: ${state}`);
      }
    }
  }
  if (ok)
    console.log(
      `Vendored skills match the lock (${Object.keys(lock.skills).length}).`,
    );
  else
    console.error(
      "Vendored skills are read-only. Restore them or re-vendor deliberately.",
    );
  return ok;
}

function vendor(skill, ref) {
  const entry = lock.skills[skill];
  if (!entry)
    throw new Error(
      `Unknown skill "${skill}". Add an entry to ${LOCK_PATH} first.`,
    );
  entry.ref = ref ?? entry.ref;

  const checkout = mkdtempSync(join(tmpdir(), "skill-"));
  try {
    const git = (...args) =>
      execFileSync("git", args, { cwd: checkout, stdio: "pipe" });
    git("init", "--quiet");
    git(
      "fetch",
      "--quiet",
      "--depth",
      "1",
      `https://github.com/${entry.repository}.git`,
      entry.ref,
    );
    git("checkout", "--quiet", "FETCH_HEAD");

    const target = join(SKILLS_DIR, skill);
    rmSync(target, { recursive: true, force: true });
    cpSync(join(checkout, entry.path), target, { recursive: true });
    if (entry.licenseFile)
      cpSync(join(checkout, entry.licenseFile), join(target, "LICENSE"));

    entry.files = hashTree(target);
    writeFileSync(LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`);
    console.log(
      `Vendored ${skill} from ${entry.repository}@${entry.ref.slice(0, 12)}.`,
    );
  } finally {
    rmSync(checkout, { recursive: true, force: true });
  }
}

function hashTree(dir) {
  const files = {};
  const walk = (current) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of entries) {
      const path = join(current, dirent.name);
      if (dirent.isDirectory()) walk(path);
      else if (dirent.isFile()) {
        files[relative(dir, path)] = createHash("sha256")
          .update(readFileSync(path))
          .digest("hex");
      }
    }
  };
  walk(dir);
  return Object.fromEntries(
    Object.entries(files).sort(([a], [b]) => a.localeCompare(b)),
  );
}
