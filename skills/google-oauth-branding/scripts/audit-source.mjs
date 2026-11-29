#!/usr/bin/env node
import { realpathSync as __wvRealpathSync } from 'node:fs';
import { fileURLToPath as __wvFileURLToPath } from 'node:url';
// 하네스는 스크립트를 심링크(~/.claude/skills/…)로 부른다. import.meta.url 은 심링크를 푼 실제 경로라서
// 풀지 않고 비교하면 main 이 조용히 안 불리고 exit 0 으로 끝난다(2026-09-14 실측). 양쪽 다 realpath 로 본다.
const __invokedDirectly = () => {
  try {
    return !!process.argv[1] && __wvRealpathSync(process.argv[1]) === __wvRealpathSync(__wvFileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const IGNORED_DIRECTORIES = new Set([".git", ".next", ".turbo", "dist", "node_modules", "coverage"]);

async function sourceFiles(root) {
  const files = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(absolute);
      else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) files.push(absolute);
    }
  }
  await visit(root);
  return files;
}

export async function auditSource(root) {
  const files = await sourceFiles(root);
  const sources = await Promise.all(files.map(async (file) => ({ file, text: await readFile(file, "utf8") })));
  const match = (pattern) => sources.filter(({ text }) => pattern.test(text)).map(({ file }) => path.relative(root, file));
  const findings = {
    gisScript: match(/accounts\.google\.com\/gsi\/client/i),
    idTokenExchange: match(/signInWithIdToken\s*\(/),
    originGuard: match(/headers\.get\(["']origin["']\)|isSameOrigin\s*\(/),
    safeNext: match(/safeNextPath|safe[_-]?next|allowed.*path|next.*allowlist/i),
    googleProviderGuard: match(/isGoogleAuthUser|app_metadata[\s\S]{0,240}provider/i),
    legacyRedirectOAuth: match(/signInWithOAuth\s*\([\s\S]{0,240}google/i),
  };
  const required = ["gisScript", "idTokenExchange", "originGuard", "safeNext", "googleProviderGuard"];
  const missing = required.filter((key) => findings[key].length === 0);
  return {
    ok: missing.length === 0,
    root,
    scannedFiles: files.length,
    findings,
    missing,
    warnings: findings.legacyRedirectOAuth.length > 0
      ? ["legacy Google redirect OAuth remains; verify the production login button no longer starts it"]
      : [],
  };
}

function parseArgs(argv) {
  const rootIndex = argv.indexOf("--root");
  const sourceIndex = argv.indexOf("--source-dir");
  const root = path.resolve(rootIndex >= 0 ? argv[rootIndex + 1] : process.cwd());
  return { repoRoot: root, sourceRoot: path.resolve(root, sourceIndex >= 0 ? argv[sourceIndex + 1] : ".") };
}

function gitContext(repoRoot) {
  try {
    const run = (...args) => execFileSync("git", ["-C", repoRoot, ...args], { encoding: "utf8" }).trim();
    return {
      head: run("rev-parse", "HEAD"),
      branch: run("rev-parse", "--abbrev-ref", "HEAD"),
      dirtyFiles: run("status", "--porcelain=v1").split("\n").filter(Boolean).length,
    };
  } catch {
    return null;
  }
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  const report = await auditSource(config.sourceRoot);
  console.log(JSON.stringify({ ...report, repository: gitContext(config.repoRoot) }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}

if (__invokedDirectly()) await main();
