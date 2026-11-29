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
import { pathToFileURL } from "node:url";

export function isGoogleWebClientId(value) {
  return /^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(value ?? "");
}

function requireHttpsUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} is not a valid URL`);
  }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error(`${label} must use HTTPS outside localhost`);
  }
  return parsed;
}

async function checkUrl(label, url, expectedKind, fetcher) {
  let parsed;
  try {
    parsed = requireHttpsUrl(url, label);
  } catch (error) {
    return { label, url, ok: false, error: error.message };
  }
  let response;
  try {
    response = await fetcher(parsed, { redirect: "follow" });
  } catch (error) {
    return { label, url, ok: false, error: `fetch_failed: ${error instanceof Error ? error.message : String(error)}` };
  }
  const contentType = response.headers.get("content-type") ?? "";
  const bytes = new Uint8Array(await response.arrayBuffer());
  const kindOk = expectedKind === "image" ? contentType.startsWith("image/") : contentType.includes("text/html");
  return {
    label,
    url,
    status: response.status,
    contentType,
    bytes: bytes.byteLength,
    ok: response.ok && kindOk && bytes.byteLength > 0,
    ...(response.ok && kindOk ? {} : { error: `expected ${expectedKind}, got ${response.status} ${contentType || "unknown"}` }),
  };
}

export async function runPreflight(config, fetcher = fetch) {
  const errors = [];
  let appOrigin = null;
  try {
    const parsed = requireHttpsUrl(config.appOrigin, "app-origin");
    appOrigin = parsed.origin;
    if (parsed.href !== `${parsed.origin}/`) errors.push("app-origin must not include a path, query, or hash");
  } catch (error) {
    errors.push(error.message);
  }
  if (!isGoogleWebClientId(config.clientId)) errors.push("client-id is not a Google Web client ID");

  const checks = await Promise.all([
    checkUrl("home", config.homeUrl, "html", fetcher),
    checkUrl("privacy", config.privacyUrl, "html", fetcher),
    checkUrl("terms", config.termsUrl, "html", fetcher),
    checkUrl("icon", config.iconUrl, "image", fetcher),
  ]);
  errors.push(...checks.filter((item) => !item.ok).map((item) => `${item.label}: ${item.error}`));
  return { ok: errors.length === 0, appOrigin, clientId: config.clientId, checks, errors };
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key?.startsWith("--")) continue;
    values[key.slice(2)] = argv[index + 1];
    index += 1;
  }
  return {
    appOrigin: values["app-origin"],
    homeUrl: values["home-url"],
    privacyUrl: values["privacy-url"],
    termsUrl: values["terms-url"],
    iconUrl: values["icon-url"],
    clientId: values["client-id"],
  };
}

async function main() {
  const report = await runPreflight(parseArgs(process.argv.slice(2)));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}

if (__invokedDirectly()) await main();
