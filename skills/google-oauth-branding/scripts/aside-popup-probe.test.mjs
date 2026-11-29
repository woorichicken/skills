import assert from "node:assert/strict";
import test from "node:test";
import { assessProbe } from "./aside-popup-probe.mjs";

test("popup probe accepts GIS origin and rejects Supabase redirect host", () => {
  const origin = "https://console.example.com";
  const good = assessProbe({
    parentUrl: `${origin}/login`,
    preAuthStatus: 401,
    popupUrl: `https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=gis_transform&origin=${encodeURIComponent(origin)}`,
  }, origin);
  assert.equal(good.ok, true);

  const bad = assessProbe({
    parentUrl: `${origin}/login`,
    preAuthStatus: 401,
    popupUrl: "https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fproject.supabase.co%2Fauth%2Fv1%2Fcallback",
  }, origin);
  assert.equal(bad.ok, false);
  assert.equal(bad.checks.noSupabaseHostname, false);
  assert.equal(bad.checks.canonicalOrigin, false);
});
