import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const verifier = new URL("./verify-html.mjs", import.meta.url).pathname;
function run(html, ...args) {
  const directory = mkdtempSync(join(tmpdir(), "eli5-html-"));
  const file = join(directory, "result.html"); writeFileSync(file, html);
  return spawnSync(process.execPath, [verifier, file, ...args], { encoding: "utf8" });
}

test("standalone 시각 explainer를 통과시킨다", () => {
  const html = `<!doctype html><html><head><title>큰 그림</title><meta name="viewport" content="width=device-width"><style>body{font-family:sans-serif}</style></head><body><section data-eli5-panel data-eli5-fact>한 줄 사실</section><section data-eli5-panel><svg role="img" aria-label="흐름"><title>흐름</title></svg></section><section data-eli5-panel><svg role="img" aria-label="결과"><title>결과</title></svg></section></body></html>`;
  const result = run(html, "--min-svg", "2", "--max-words", "50");
  assert.equal(result.status, 0, result.stdout + result.stderr); assert.equal(JSON.parse(result.stdout).ok, true);
});

test("글뿐이거나 외부 자산·비밀이 든 HTML을 거부한다", () => {
  const html = `<!doctype html><html><head><title>실패</title><meta name="viewport" content="width=device-width"><script src="https://cdn.example/x.js"></script></head><body><section data-eli5-panel data-eli5-fact>Bearer abcdefghijklmnop</section><section data-eli5-panel>글</section><section data-eli5-panel>글</section><svg></svg></body></html>`;
  const result = run(html, "--min-svg", "2"); const output = JSON.parse(result.stdout);
  assert.equal(result.status, 1); assert.ok(output.errors.some((value) => value.startsWith("svg_too_few"))); assert.ok(output.errors.includes("external_asset")); assert.ok(output.errors.includes("secret_like_content")); assert.ok(output.errors.some((value) => value.startsWith("svg_accessibility")));
});

test("분류형 설명은 분류 패널과 두 개 이상의 처리 경로를 요구한다", () => {
  const shell = (classification) => `<!doctype html><html><head><title>분류</title><meta name="viewport" content="width=device-width"></head><body><section data-eli5-panel data-eli5-fact ${classification ? "data-eli5-classification" : ""}>분류</section><section data-eli5-panel ${classification ? "data-eli5-route" : ""}><svg role="img" aria-label="경로1"></svg></section><section data-eli5-panel ${classification ? "data-eli5-route" : ""}><svg role="img" aria-label="경로2"></svg></section></body></html>`;
  const passed = run(shell(true), "--min-svg", "2", "--require-classification"); assert.equal(passed.status, 0, passed.stdout);
  const failed = run(shell(false), "--min-svg", "2", "--require-classification"); const output = JSON.parse(failed.stdout); assert.equal(failed.status, 1); assert.ok(output.errors.includes("classification_missing"));
});

test("--artifact 는 shell 을 금지하고 Google Fonts 만 외부 자원으로 허용한다", () => {
  const fragment = (extra = "") => `<title>배포본</title><style>body{background:#fff}</style>${extra}<section data-eli5-panel data-eli5-fact>사실</section><section data-eli5-panel><svg role="img" aria-label="흐름"><title>흐름</title></svg></section><section data-eli5-panel><svg role="img" aria-label="결과"><title>결과</title></svg></section>`;

  // 허용 호스트(Google Fonts)는 통과 — 아티팩트 CSP 가 이것만 받는다.
  const fonts = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR&display=swap">`;
  const passed = run(fragment(fonts), "--min-svg", "2", "--max-words", "50", "--artifact");
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);

  // 다른 호스트는 CSP 에 조용히 막히므로 여기서 잡아야 한다.
  const blocked = run(fragment(`<link rel="stylesheet" href="https://unpkg.com/x.css">`), "--min-svg", "2", "--max-words", "50", "--artifact");
  assert.equal(blocked.status, 1);
  assert.ok(JSON.parse(blocked.stdout).errors.includes("external_asset"));

  // shell 을 남긴 채 배포하면 호스트 skeleton 과 이중 문서가 된다.
  const shelled = run(`<!doctype html><html><head>${fragment()}</head><body></body></html>`, "--min-svg", "2", "--max-words", "50", "--artifact");
  const output = JSON.parse(shelled.stdout);
  assert.equal(shelled.status, 1);
  assert.ok(output.errors.includes("artifact_doctype_present"));
  assert.ok(output.errors.includes("artifact_shell_present"));

  // standalone 모드에서는 Google Fonts 도 여전히 금지다(오프라인 재현성).
  const standalone = run(`<!doctype html><html><head><meta name="viewport" content="width=device-width">${fragment(fonts)}</head><body></body></html>`, "--min-svg", "2", "--max-words", "50");
  assert.equal(standalone.status, 1);
  assert.ok(JSON.parse(standalone.stdout).errors.includes("external_asset"));
});

test("--require-feedback 는 의견 UI 주입 여부를 본다", () => {
  const base = (fb) => `<!doctype html><html><head><title>의견</title><meta name="viewport" content="width=device-width"></head><body><section data-eli5-panel data-eli5-fact><h2>하나</h2></section><section data-eli5-panel><h2>둘</h2><svg role="img" aria-label="a"></svg></section><section data-eli5-panel><h2>셋</h2><svg role="img" aria-label="b"></svg></section>${fb ? "<!-- eli5:feedback:start --><!-- eli5:feedback:end -->" : ""}</body></html>`;
  const withFb = run(base(true), "--min-svg", "2", "--require-feedback");
  assert.equal(withFb.status, 0, withFb.stdout);
  const without = run(base(false), "--min-svg", "2", "--require-feedback");
  assert.equal(without.status, 1);
  assert.ok(JSON.parse(without.stdout).errors.some((e) => e.startsWith("feedback_block")));
  // 옵션을 안 주면 예전처럼 통과해야 한다 — 기존 문서를 갑자기 실패시키지 않는다
  assert.equal(run(base(false), "--min-svg", "2").status, 0);
});

test("--require-example 는 실물 예시 블록을 요구하고, 예시 글은 설명 예산과 따로 센다", () => {
  const words = (n) => Array.from({ length: n }, (_, i) => `낱말${i}`).join(" ");
  const page = (example) => `<!doctype html><html><head><title>예시</title><meta name="viewport" content="width=device-width"><style>pre[data-eli5-example]{color:red}</style></head><body><section data-eli5-panel data-eli5-fact><h2>하나</h2>짧은 설명</section><section data-eli5-panel><h2>둘</h2><svg role="img" aria-label="a"></svg>${example}</section><section data-eli5-panel><h2>셋</h2><svg role="img" aria-label="b"></svg></section></body></html>`;

  // 예시가 없으면 실패 — 그림만 있는 제안은 「그래서 뭘 적는다는 거지」가 남는다
  const missing = run(page(""), "--min-svg", "2", "--require-example");
  assert.equal(missing.status, 1);
  assert.ok(JSON.parse(missing.stdout).errors.includes("example_missing"));

  // 예시 안의 글은 --max-words 에 들어가지 않는다 — 겹친 div 도 짝을 맞춰 통째로 뗀다
  const nested = `<div data-eli5-example><div><pre>${words(40)}</pre></div><p>${words(10)}</p></div>`;
  const passed = run(page(nested), "--min-svg", "2", "--max-words", "20", "--require-example");
  const output = JSON.parse(passed.stdout);
  assert.equal(passed.status, 0, passed.stdout);
  assert.equal(output.exampleCount, 1);
  assert.equal(output.exampleWordCount, 50);
  assert.ok(output.wordCount <= 20);

  // 예시도 따로 상한이 있다 — 설명을 예시 블록에 숨기지 못하게
  const bloated = run(page(`<pre data-eli5-example>${words(60)}</pre>`), "--min-svg", "2", "--max-example-words", "30");
  assert.equal(bloated.status, 1);
  assert.ok(JSON.parse(bloated.stdout).errors.includes("example_budget:60>30"));

  // 옵션을 안 주면 예전 문서는 그대로 통과한다
  assert.equal(run(page(""), "--min-svg", "2").status, 0);
});

test("data-eli5-quotes 의 원문 인용은 설명 예산에서 빼고 따로 센다", () => {
  const quote = "주신 말 ".repeat(300);
  const shell = (marked) => `<!doctype html><html><head><title>회차</title><meta name="viewport" content="width=device-width"></head><body><section data-eli5-panel data-eli5-fact>사실</section><section data-eli5-panel><svg role="img" aria-label="흐름"></svg></section><section data-eli5-panel><details ${marked ? "data-eli5-quotes" : ""}><summary>4차</summary><div><table><tr><td>${quote}</td></tr></table></div></details></section></body></html>`;
  const passed = run(shell(true), "--min-svg", "1", "--max-words", "50"); const ok = JSON.parse(passed.stdout);
  assert.equal(passed.status, 0, passed.stdout); assert.equal(ok.quoteCount, 1); assert.equal(ok.quoteWordCount, 601);
  const failed = run(shell(false), "--min-svg", "1", "--max-words", "50"); const output = JSON.parse(failed.stdout);
  assert.equal(failed.status, 1); assert.ok(output.errors.some((value) => value.startsWith("text_budget")));
});

// 폰 폭 판정 — 2026-11-08 실측: viewBox 640 짜리 SVG 가 390 폰에서 320px 로 줄어 글자가 6px 이었다(가로 넘침은 0).
// 정적 검사로는 못 잡아서 실제 브라우저(agent-browser)로 연다. 없으면 건너뛴다.
const hasBrowser = spawnSync("agent-browser", ["--version"], { encoding: "utf8" }).status === 0;
test("--mobile: 390 에서 SVG 글자가 작으면 실패, 주입 뒤엔 「눌러서 크게」(--allow-zoom)로만 통과, 좁은 화면용 SVG 가 있으면 그냥 통과", { skip: !hasBrowser && "agent-browser 없음" }, () => {
  const wide = (label) => `<svg viewBox="0 0 640 200" role="img" aria-label="${label}"><rect x="10" y="10" width="200" height="60" fill="#eef"/><text x="20" y="45" font-size="12">${label} 단계 이름</text><text x="400" y="45" font-size="13">결과</text></svg>`;
  const narrow = (label) => `<svg data-eli5-narrow viewBox="0 0 320 200" role="img" aria-label="${label} 세로"><text x="20" y="45" font-size="13">${label} 단계 이름</text><text x="20" y="120" font-size="13">결과</text></svg>`;
  const page = (withNarrow) => `<!doctype html><html><head><title>폰</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;font-family:sans-serif}svg{display:block;width:100%;height:auto}</style></head><body><section data-eli5-panel data-eli5-fact><h2>하나</h2>사실</section><section data-eli5-panel><h2>둘</h2>${wide("흐름")}${withNarrow ? narrow("흐름") : ""}</section><section data-eli5-panel><h2>셋</h2>${wide("결과")}${withNarrow ? narrow("결과") : ""}</section></body></html>`;
  const injector = new URL("./add-feedback.mjs", import.meta.url).pathname;
  const make = (withNarrow) => {
    const file = join(mkdtempSync(join(tmpdir(), "eli5-mobile-")), "eli5-mobile.html"); writeFileSync(file, page(withNarrow)); return file;
  };
  const verify = (file, ...args) => { const r = spawnSync(process.execPath, [verifier, file, "--min-svg", "2", ...args], { encoding: "utf8" }); return { status: r.status, out: JSON.parse(r.stdout) }; };

  // 옛 판(주입 전): 640 폭 그림이 화면 폭으로 줄어 글자 11px 미만
  const plain = make(false);
  const before = verify(plain, "--mobile");
  assert.equal(before.status, 1);
  assert.ok(before.out.errors.some((value) => value.startsWith("mobile_svg_text:")), JSON.stringify(before.out));
  assert.equal(before.out.mobile.overflowPx, 0);

  // 주입 뒤: 그림 전체는 그대로, 「눌러서 크게」 화면에서 11px 이상 — 하지만 새 문서는 좁은 화면용 그림을 그려야 해서 기본은 실패
  assert.equal(spawnSync(process.execPath, [injector, plain], { encoding: "utf8" }).status, 0);
  const zoomOnly = verify(plain, "--mobile");
  assert.equal(zoomOnly.status, 1);
  assert.ok(zoomOnly.out.errors.includes("mobile_svg_needs_narrow:2"), JSON.stringify(zoomOnly.out));
  const allowed = verify(plain, "--mobile", "--allow-zoom");
  assert.equal(allowed.status, 0, JSON.stringify(allowed.out));
  assert.equal(allowed.out.mobile.svgZoomed, 2);
  assert.ok(allowed.out.mobile.svgMinFontPx >= 11);
  assert.equal(allowed.out.mobile.fixedRatio, 0, "크게 보기 화면은 닫힌 채로 남아야 한다");

  // 좁은 화면용 SVG(data-eli5-narrow)가 있으면 그게 보이고 그대로 통과 — 그림 수에는 안 센다
  const drawn = make(true);
  assert.equal(spawnSync(process.execPath, [injector, drawn], { encoding: "utf8" }).status, 0);
  const ok = verify(drawn, "--mobile", "--require-feedback");
  assert.equal(ok.status, 0, JSON.stringify(ok.out));
  assert.equal(ok.out.mobile.svgZoomed, 0);
  assert.ok(ok.out.mobile.svgMinFontPx >= 11);

  // 데스크톱 폭에서는 넓은 그림이 그대로 보인다(좁은 판은 숨음, 크게 보기 없음)
  const desk = verify(drawn, "--viewport", "1280x800");
  assert.equal(desk.status, 0, JSON.stringify(desk.out));
  assert.equal(desk.out.mobile.svgZoomed, 0);
  assert.equal(desk.out.svgCount - 2, 2);
});
