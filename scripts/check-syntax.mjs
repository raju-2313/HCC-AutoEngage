#!/usr/bin/env node
/**
 * scripts/check-syntax.mjs
 * Parses every JavaScript file in the repository with `node --check`.
 *
 * The previous `lint` script only checked src/index.js, so a syntax error in
 * any other module could reach main (and therefore Railway) unnoticed.
 */

import { readdirSync } from "node:fs";
import { join, extname, relative } from "node:path";
import { execFileSync } from "node:child_process";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".agents",
  "coverage",
  "learning-content",
  "scratch",
]);
const EXTENSIONS = new Set([".js", ".mjs", ".cjs"]);

function collectFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      files.push(...collectFiles(join(dir, entry.name)));
    } else if (EXTENSIONS.has(extname(entry.name))) {
      files.push(join(dir, entry.name));
    }
  }
  return files;
}

const files = collectFiles(".").sort();
const failures = [];

for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    failures.push({
      file: relative(process.cwd(), file),
      output: err.stderr?.toString() || err.message,
    });
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\u2717 ${failure.file}\n${failure.output}`);
  }
  console.error(
    `\n${failures.length} of ${files.length} file(s) failed the syntax check.`,
  );
  process.exit(1);
}

console.log(`\u2713 Syntax check passed for ${files.length} files.`);
