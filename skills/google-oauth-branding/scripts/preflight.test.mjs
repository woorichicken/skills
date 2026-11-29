import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { runPreflight } from "./preflight.mjs";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XwW5WQAAAABJRU5ErkJggg==", "base64");

test("public branding preflight accepts reachable legal pages and image", async () => {
  const server = createServer((request, response) => {
    if (request.url === "/icon.png") {
      response.writeHead(200, { "content-type": "image/png" });
      response.end(png);
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end("<h1>ok</h1>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    const report = await runPreflight({
      appOrigin: origin,
      homeUrl: origin,
      privacyUrl: `${origin}/privacy`,
      termsUrl: `${origin}/terms`,
      iconUrl: `${origin}/icon.png`,
      clientId: "123456789-test.apps.googleusercontent.com",
    });
    assert.equal(report.ok, true);
    assert.equal(report.checks.length, 4);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test("preflight rejects a malformed client id", async () => {
  const htmlResponse = () => new Response("<h1>ok</h1>", { status: 200, headers: { "content-type": "text/html" } });
  const report = await runPreflight({
    appOrigin: "https://console.example.com",
    homeUrl: "https://example.com",
    privacyUrl: "https://example.com/privacy",
    termsUrl: "https://example.com/terms",
    iconUrl: "https://example.com/icon.png",
    clientId: "secret-looking-value",
  }, async (url) => url.pathname.endsWith(".png")
    ? new Response(png, { status: 200, headers: { "content-type": "image/png" } })
    : htmlResponse());
  assert.equal(report.ok, false);
  assert.ok(report.errors.includes("client-id is not a Google Web client ID"));
});
