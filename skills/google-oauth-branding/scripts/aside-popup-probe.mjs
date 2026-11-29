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
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function assessProbe(probe, expectedOrigin) {
  const decodedPopup = decodeURIComponent(probe.popupUrl ?? "");
  const checks = {
    loggedOutBeforeProbe: probe.preAuthStatus === 401,
    googlePopup: (probe.popupUrl ?? "").startsWith("https://accounts.google.com/"),
    noSupabaseHostname: !/supabase\.(co|com|io)/i.test(probe.popupUrl ?? ""),
    canonicalOrigin: decodedPopup.includes(expectedOrigin),
    parentStayedCanonical: (probe.parentUrl ?? "").startsWith(expectedOrigin),
  };
  return { ok: Object.values(checks).every(Boolean), checks, probe };
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key?.startsWith("--")) continue;
    values[key.slice(2)] = argv[index + 1];
    index += 1;
  }
  if (!values["target-id"] || !values["app-origin"]) throw new Error("--target-id and --app-origin are required");
  const origin = new URL(values["app-origin"]).origin;
  return {
    targetId: values["target-id"],
    origin,
    loginUrl: new URL(values["login-path"] ?? "/login", origin).href,
    protectedPath: values["protected-path"] ?? "/api/projects",
  };
}

export function buildAsideCode(config) {
  const target = JSON.stringify(config.targetId);
  const loginUrl = JSON.stringify(config.loginUrl);
  const protectedPath = JSON.stringify(config.protectedPath);
  return `
await attachBrowserTab(${target});
if (!page.url().startsWith(${loginUrl})) await page.goto(${loginUrl});
const pre = await page.evaluate(async (path) => {
  const response = await fetch(path, { credentials: "include", cache: "no-store" });
  return { status: response.status, ok: response.ok };
}, ${protectedPath});
await snapshot(page);
let button = page.locator('iframe[title="Google 계정으로 로그인 버튼"]');
if (await button.count() === 0) button = page.getByRole("button", { name: /Google 계정으로/ });
if (await button.count() !== 1) throw new Error("Google sign-in button not found or ambiguous");
const popupPromise = page.waitForEvent("popup", { timeout: 10000 });
await button.click();
const popup = await popupPromise;
const popupUrl = String(typeof popup.url === "function" ? popup.url() : popup.url);
console.log("__GOOGLE_OAUTH_PROBE__" + JSON.stringify({
  parentUrl: page.url(),
  preAuthStatus: pre.status,
  popupUrl,
}));
`;
}

function stripAnsi(value) {
  return value.replace(/\u001b\[[0-9;]*m/g, "");
}

function main() {
  const config = parseArgs(process.argv.slice(2));
  const run = spawnSync("aside", ["repl", buildAsideCode(config)], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  const combined = stripAnsi(`${run.stdout ?? ""}\n${run.stderr ?? ""}`);
  const marker = combined.match(/__GOOGLE_OAUTH_PROBE__(\{[^\n]+\})/);
  if (!marker) {
    console.error(combined.trim());
    console.error("probe output marker missing");
    process.exitCode = 1;
    return;
  }
  const report = assessProbe(JSON.parse(marker[1]), config.origin);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.ok && run.status === 0 ? 0 : 1;
}

if (__invokedDirectly()) main();
