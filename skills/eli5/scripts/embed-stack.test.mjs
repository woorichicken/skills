import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = new URL("./embed-stack.mjs", import.meta.url).pathname;
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

const STACK = `<!DOCTYPE html><html lang="ko"><head><title>예시 서비스 구조도</title><style>*{margin:0}</style></head>
<body><div class="scroller"><div class="canvas" style="width:1140px">"따옴표" & <b>굵게</b></div></div></body></html>`;
const ELI5 = `<!doctype html><html><head><title>설명</title></head><body>
<section data-eli5-panel><h2>큰 그림</h2><div data-eli5-stack></div></section>
</body></html>`;

function files(eli5 = ELI5, stack = STACK) {
  const dir = mkdtempSync(join(tmpdir(), "eli5-stack-"));
  const e = join(dir, "eli5-x.html");
  const s = join(dir, "stack.html");
  writeFileSync(e, eli5);
  writeFileSync(s, stack);
  return { e, s };
}
const count = (s, needle) => s.split(needle).length - 1;

test("자리 표시에 구조도를 srcdoc iframe 으로 넣는다", () => {
  const { e, s } = files();
  const r = run(e, s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = readFileSync(e, "utf8");
  assert.equal(count(out, "eli5:stack:start"), 1);
  assert.ok(out.includes('<iframe id="eli5StackFrame"'), "iframe 이 있어야 한다");
  assert.ok(out.includes("예시 서비스 구조도 — 공식 로고 구조도"), "구조도 제목을 iframe title 로 쓴다");
  assert.ok(!/srcdoc="[^"]*"따옴표/.test(out), "srcdoc 안의 큰따옴표는 이스케이프돼야 속성이 안 끊긴다");
  assert.ok(out.includes("&quot;따옴표&quot; &amp; &lt;b&gt;"), "& · \" · < 를 이스케이프한다");
  assert.ok(out.includes("eli5FitCanvas"), "폭 맞춤 스크립트가 구조도 안에 들어간다");
  assert.ok(out.includes("scrollHeight"), "iframe 높이 맞춤 스크립트가 있다");
  assert.ok(out.indexOf("eli5:stack:start") < out.indexOf("</section>"), "자리 표시가 있던 곳(패널 안)에 들어간다");
});

test("두 번 돌리면 새 구조도로 바꾸고 블록은 하나다(멱등)", () => {
  const { e, s } = files();
  run(e, s);
  writeFileSync(s, STACK.replace("예시 서비스 구조도", "두 번째 판"));
  const r = run(e, s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = readFileSync(e, "utf8");
  assert.equal(count(out, "eli5:stack:start"), 1);
  assert.equal(count(out, "eli5:stack-fit"), 1, "폭 맞춤도 한 번만");
  assert.ok(out.includes("두 번째 판") && !out.includes("예시 서비스 구조도 — "), "옛 구조도는 사라진다");
});

test("자리 표시가 없으면 exit 1 로 멈추고 파일을 건드리지 않는다", () => {
  const { e, s } = files(ELI5.replace("<div data-eli5-stack></div>", ""));
  const before = readFileSync(e, "utf8");
  const r = run(e, s);
  assert.equal(r.status, 1);
  assert.equal(readFileSync(e, "utf8"), before);
});

test("인자가 모자라면 exit 2", () => {
  assert.equal(run().status, 2);
});
