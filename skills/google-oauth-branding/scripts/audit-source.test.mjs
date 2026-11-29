import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { auditSource } from "./audit-source.mjs";

test("source audit distinguishes complete GIS boundaries from redirect OAuth", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "google-auth-audit-"));
  try {
    await writeFile(path.join(root, "login.tsx"), 'const src = "https://accounts.google.com/gsi/client";\n');
    await writeFile(path.join(root, "route.ts"), `
      const origin = request.headers.get("origin");
      await supabase.auth.signInWithIdToken({ provider: "google", token });
      safeNextPath(next);
      isGoogleAuthUser(user);
    `);
    const report = await auditSource(root);
    assert.equal(report.ok, true);
    assert.deepEqual(report.missing, []);
    assert.deepEqual(report.warnings, []);

    await writeFile(path.join(root, "legacy.ts"), 'supabase.auth.signInWithOAuth({ provider: "google" });\n');
    const legacy = await auditSource(root);
    assert.equal(legacy.ok, true);
    assert.equal(legacy.warnings.length, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("source audit fails when token exchange and guards are absent", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "google-auth-audit-missing-"));
  try {
    await writeFile(path.join(root, "login.tsx"), 'const button = "Google";\n');
    const report = await auditSource(root);
    assert.equal(report.ok, false);
    assert.ok(report.missing.includes("idTokenExchange"));
    assert.ok(report.missing.includes("originGuard"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
