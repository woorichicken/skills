import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = new URL("./add-feedback.mjs", import.meta.url).pathname;

function withFile(html, name = "eli5-x.html") {
  const dir = mkdtempSync(join(tmpdir(), "eli5-fb-"));
  const file = join(dir, name);
  writeFileSync(file, html);
  return file;
}
const run = (file, ...args) => spawnSync(process.execPath, [script, file, ...args], { encoding: "utf8" });
const countMarks = (s) => (s.match(/eli5:feedback:start/g) ?? []).length;

const PANELS = `<!doctype html><html><head><title>큰 그림</title></head><body>
<section data-eli5-panel="개요"><h2>개요</h2></section>
<section data-eli5-panel="흐름"><h2>흐름</h2></section>
</body></html>`;

test("패널이 있는 문서에 의견 UI를 주입한다", () => {
  const file = withFile(PANELS);
  const r = run(file);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = readFileSync(file, "utf8");
  assert.equal(countMarks(out), 1);
  assert.ok(out.includes("eli5-fb-copy"), "복사 버튼이 있어야 한다");
  assert.ok(out.includes("eli5-fb-save") && out.includes("Blob("), "클립보드가 막혀도 파일로 넘길 수 있어야 한다");
  assert.ok(out.includes("</body>"), "body 닫는 태그를 살려야 한다");
  assert.ok(out.indexOf("eli5:feedback:start") < out.indexOf("</body>"), "body 안에 넣어야 한다");
});

test("두 번 돌려도 블록이 하나만 남는다 (멱등)", () => {
  const file = withFile(PANELS);
  run(file);
  const first = readFileSync(file, "utf8");
  const r2 = run(file);
  assert.equal(r2.status, 0);
  const second = readFileSync(file, "utf8");
  assert.equal(countMarks(second), 1, "재주입이 블록을 늘리면 안 된다");
  assert.equal(first, second, "같은 입력이면 결과도 같아야 한다");
});

test("패널이 없으면 붙이지 않고 실패로 알린다", () => {
  const file = withFile(`<!doctype html><html><head><title>없음</title></head><body><p>글만</p></body></html>`);
  const r = run(file);
  assert.equal(r.status, 1, "조용히 통과하면 '붙었겠지'가 된다");
  assert.ok(/건너뜀/.test(r.stderr));
  assert.equal(countMarks(readFileSync(file, "utf8")), 0);
});

test("body 태그가 없는 아티팩트 배포본에도 붙는다", () => {
  const file = withFile(`<title>배포본</title><section data-eli5-panel="개요"><h2>개요</h2></section>`);
  const r = run(file);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(countMarks(readFileSync(file, "utf8")), 1);
});

test("--check 는 주입 여부만 보고 고치지 않는다", () => {
  const file = withFile(PANELS);
  const before = readFileSync(file, "utf8");
  const miss = run(file, "--check");
  assert.equal(miss.status, 1);
  assert.ok(/MISS/.test(miss.stdout));
  assert.equal(readFileSync(file, "utf8"), before, "--check 가 파일을 바꾸면 안 된다");

  run(file);
  const ok = run(file, "--check");
  assert.equal(ok.status, 0);
  assert.ok(/^ok /m.test(ok.stdout));
});

test("문서 이름을 심어 어느 설명의 의견인지 알 수 있게 한다", () => {
  const file = withFile(PANELS, "eli5-live-qa-sweep.html");
  run(file);
  const out = readFileSync(file, "utf8");
  assert.ok(out.includes('"eli5-live-qa-sweep.html"'), "복사 텍스트에 문서명이 들어가야 한다");
});

test("복사 텍스트의 제목에 버튼 글자가 섞이지 않는다", () => {
  // 버튼을 제목(h2) 안에 넣기 때문에 textContent 를 그냥 읽으면 '큰 그림의견' 이 된다.
  // 주입된 코드가 제목 원문을 먼저 잡아두는지 소스로 확인한다.
  const file = withFile(PANELS);
  run(file);
  const out = readFileSync(file, "utf8");
  assert.ok(out.includes("data-eli5-title"), "제목 원문을 따로 저장해야 한다");
  assert.ok(
    out.indexOf("setAttribute('data-eli5-title'") < out.indexOf("h.appendChild(btn)"),
    "버튼을 붙이기 전에 제목을 잡아둬야 한다",
  );
});
