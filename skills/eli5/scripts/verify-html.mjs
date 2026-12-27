#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : Number(process.argv[index + 1]);
}

const file = process.argv[2];
if (!file || file.startsWith("--")) {
  process.stderr.write("usage: verify-html.mjs <file> [--min-svg N] [--max-words N] [--artifact] [--require-feedback] [--require-summary] [--require-example] [--max-example-words N] [--mobile | --viewport WxH] [--allow-zoom]\n");
  process.exit(2);
}

const html = readFileSync(file, "utf8");
const minSvg = option("min-svg", 2);
const maxWords = option("max-words", 500);
const requireClassification = process.argv.includes("--require-classification");
// 설명은 대개 한 번에 끝나지 않는다. 패널마다 의견을 적고 한 번에 복사하는 UI 가 있어야
// 사람이 "여기 이 부분" 을 정확히 지목해 되돌려줄 수 있다. add-feedback.mjs 가 주입한다.
const requireFeedback = process.argv.includes("--require-feedback");
// 2차부터는 맨 위에 3줄 요약(바뀐 것 / 볼 곳 / 멈춰도 되나)이 있어야 한다.
// 회차가 쌓이면 문서가 길어지는데, 읽는 사람은 매번 처음부터 읽지 않는다.
const requireSummary = process.argv.includes("--require-summary");
// 제안·계획·구조를 설명할 때는 그림과 비유만으로 끝내지 않는다 — 실제로 생길 것의 실물 한 조각
// (추가될 파일의 몇 줄, 한 건이 처음부터 끝까지 흐르는 모습)이 있어야 「그래서 뭘 적는다는 거지」가 안 남는다.
// 2026-10-27 실측: 흐름 그림만 있어 「무엇을 추가한다는 건지 모르겠다」는 의견을 들었다.
const requireExample = process.argv.includes("--require-example");
// 예시는 보여 주는 실물이라 설명 예산(--max-words)과 따로 센다. 같이 세면 예산을 맞추려고 예시부터 빠진다.
const maxExampleWords = option("max-example-words", 250);
// 아티팩트 배포본은 호스트가 <!doctype>…<head>…<body> 를 감싸므로 그 태그를 직접
// 넣으면 중첩 문서가 된다. 그래서 shell 검사를 끄고, 대신 CSP 허용 호스트만
// 외부 자원으로 허용한다(Google Fonts stylesheet + cdnjs script). 나머지 호스트는
// 조용히 차단돼 폰트가 폴백되거나 라이브러리가 undefined 가 된다.
const artifactMode = process.argv.includes("--artifact");
const ALLOWED_STYLESHEET = /^https:\/\/fonts\.googleapis\.com\//i;
const ALLOWED_SCRIPT = /^https:\/\/(?:cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net\/npm|cdn\.tailwindcss\.com|code\.jquery\.com)\//i;
const svgCount = (html.match(/<svg\b/gi) ?? []).length;
// 좁은 화면용 두 번째 그림(data-eli5-narrow)은 같은 그림의 다른 판이라 「그림 수」에 세지 않는다(접근성 검사는 둘 다 한다).
const narrowSvgCount = (html.match(/<svg\b[^>]*\bdata-eli5-narrow\b/gi) ?? []).length;
const accessibleSvgCount = (html.match(/<svg\b(?=[^>]*\brole=["']img["'])[^>]*>/gi) ?? []).length;
const panelCount = (html.match(/\bdata-eli5-panel(?:\s|=|>)/gi) ?? []).length;
const factCount = (html.match(/\bdata-eli5-fact(?:\s|=|>)/gi) ?? []).length;
const classificationCount = (html.match(/\bdata-eli5-classification(?:\s|=|>)/gi) ?? []).length;
const routeCount = (html.match(/\bdata-eli5-route(?:\s|=|>|\/)/gi) ?? []).length;
const feedbackCount = (html.match(/eli5:feedback:start/g) ?? []).length;
const summaryCount = (html.match(/\bdata-eli5-summary(?:\s|=|>)/gi) ?? []).length;
// 표시 속성(data-eli5-example 등)이 붙은 요소를 같은 이름의 닫는 태그까지 통째로 떼어 낸다(안에 같은 태그가 겹쳐도 짝을 센다).
function splitMarked(source, attribute) {
  const blocks = [];
  let rest = source;
  // 뒤 글자는 lookahead 로 본다 — 소비하면 `>` 를 먹고 다음 태그까지 여는 태그로 읽는다(겹친 div 에서 실측).
  const opener = new RegExp(`<([a-z][a-z0-9-]*)\\b[^>]*\\b${attribute}(?=[\\s=>/])[^>]*>`, "i");
  for (let match = opener.exec(rest); match; match = opener.exec(rest)) {
    const tag = match[1].toLowerCase();
    const scanner = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
    scanner.lastIndex = match.index + match[0].length;
    let depth = 1;
    let end = rest.length;
    for (let token = scanner.exec(rest); token; token = scanner.exec(rest)) {
      depth += token[1] ? -1 : 1;
      if (depth === 0) { end = token.index + token[0].length; break; }
    }
    blocks.push(rest.slice(match.index, end));
    rest = rest.slice(0, match.index) + " " + rest.slice(end);
  }
  return { blocks, rest };
}
function visibleText(source) {
  return source
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const countWords = (value) => (value === "" ? 0 : value.split(/\s+/).length);
const { blocks: examples, rest: withoutExamples } = splitMarked(html, "data-eli5-example");
// 「이번 판에서 고친 것」의 원문 인용은 설명이 아니라 사용자 말이다 — 회차가 쌓여도 지우지 않으므로 예산에서 뺀다(4차에서 인용만 300단어).
const { blocks: quoteBlocks, rest: proseHtml } = splitMarked(withoutExamples, "data-eli5-quotes");
const exampleCount = examples.length;
const exampleWordCount = examples.reduce((sum, block) => sum + countWords(visibleText(block)), 0);
const quoteCount = quoteBlocks.length;
const quoteWordCount = quoteBlocks.reduce((sum, block) => sum + countWords(visibleText(block)), 0);
const wordCount = countWords(visibleText(proseHtml));
const errors = [];

if (artifactMode) {
  // 배포본에는 shell 이 없어야 한다 — 있으면 호스트 skeleton 과 이중으로 감싸진다.
  if (/<!doctype html>/i.test(html)) errors.push("artifact_doctype_present");
  if (/<html\b/i.test(html) || /<head\b/i.test(html) || /<body\b/i.test(html)) errors.push("artifact_shell_present");
} else {
  if (!/^\s*<!doctype html>/i.test(html)) errors.push("doctype_missing");
  if (!/<html\b/i.test(html) || !/<head\b/i.test(html) || !/<body\b/i.test(html)) errors.push("html_shell_missing");
  if (!/<meta\b[^>]*name=["']viewport["']/i.test(html)) errors.push("viewport_missing");
}
if (!/<title>[^<]+<\/title>/i.test(html)) errors.push("title_missing");
if (svgCount - narrowSvgCount < minSvg) errors.push(`svg_too_few:${svgCount - narrowSvgCount}<${minSvg}`);
if (accessibleSvgCount !== svgCount) errors.push(`svg_accessibility:${accessibleSvgCount}/${svgCount}`);
if (panelCount < 3) errors.push(`panels_too_few:${panelCount}<3`);
if (factCount < 1) errors.push("fact_marker_missing");
if (wordCount > maxWords) errors.push(`text_budget:${wordCount}>${maxWords}`);
if (requireClassification && classificationCount < 1) errors.push("classification_missing");
if (requireClassification && routeCount < 2) errors.push(`classification_routes_too_few:${routeCount}<2`);
if (requireFeedback && feedbackCount !== 1) errors.push(`feedback_block:${feedbackCount}!=1`);
if (requireSummary && summaryCount !== 1) errors.push(`summary_block:${summaryCount}!=1`);
if (requireExample && exampleCount < 1) errors.push("example_missing");
if (exampleWordCount > maxExampleWords) errors.push(`example_budget:${exampleWordCount}>${maxExampleWords}`);
const externalRefs = [
  ...html.matchAll(/<(?:script|img)\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/gi),
].map((m) => ({ kind: "script", url: m[1] }));
externalRefs.push(
  ...[...html.matchAll(/<link\b[^>]*\bhref=["'](https?:\/\/[^"']+)["']/gi)].map((m) => ({
    kind: "stylesheet",
    url: m[1],
  })),
);
const disallowed = externalRefs.filter(({ kind, url }) => {
  if (!artifactMode) return true;
  return kind === "stylesheet" ? !ALLOWED_STYLESHEET.test(url) : !ALLOWED_SCRIPT.test(url);
});
if (disallowed.length > 0) errors.push("external_asset");
if (/(?:Bearer\s+[A-Za-z0-9._~+/=-]{12,}|\b(?:sk|ghp|sbp)_[A-Za-z0-9_-]{12,}|BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY)/i.test(html)) errors.push("secret_like_content");

// 폰 폭 판정 — 정적 검사로는 「읽히는가」를 못 잰다. 2026-11-08 실측: 390 폭에서 가로 넘침은 0 이었는데
// viewBox 640 짜리 SVG 가 320px 로 줄어 글자가 6px 이 됐다(폰에서 못 읽음). 실제 브라우저로 열어 렌더된 글자 크기를 잰다.
// --mobile = --viewport 390x844. agent-browser(로그인 불필요)가 없으면 판정을 못 하므로 실패로 둔다 — 조용히 넘기면 통과처럼 보인다.
const MOBILE_MIN_SVG_FONT_PX = 11;   // 폰에서 읽히는 최소 글자(CSS px)
const MOBILE_MAX_FIXED_RATIO = 0.2;  // 고정·sticky 요소가 화면 높이에서 차지해도 되는 몫
const viewportArg = process.argv.includes("--mobile") ? "390x844" : (() => {
  const index = process.argv.indexOf("--viewport");
  return index < 0 ? null : process.argv[index + 1];
})();
let mobile = null;
if (viewportArg) {
  const [width, height] = String(viewportArg).split("x").map(Number);
  mobile = measureInBrowser(resolve(file), width, height);
  if (mobile.error) errors.push(`mobile_unmeasured:${mobile.error}`);
  else {
    if (mobile.overflowPx > 0) errors.push(`mobile_overflow:${mobile.overflowPx}px`);
    if (mobile.svgTextCount > 0 && mobile.svgMinFontPx < MOBILE_MIN_SVG_FONT_PX) errors.push(`mobile_svg_text:${mobile.svgMinFontPx}<${MOBILE_MIN_SVG_FONT_PX}`);
    // 2회차(2026-11-08): 세 대안을 390 으로 비교해 「좁은 화면용 두 번째 SVG(data-eli5-narrow)」가 가장 잘 읽혔다.
    // 「눌러서 크게 보기」는 옛 문서용 안전망이라, 새 문서가 거기에 기대면 실패시킨다(--allow-zoom 으로 허용).
    if (mobile.svgZoomed > 0 && !process.argv.includes("--allow-zoom")) errors.push(`mobile_svg_needs_narrow:${mobile.svgZoomed}`);
    if (mobile.fixedRatio > MOBILE_MAX_FIXED_RATIO) errors.push(`mobile_fixed:${mobile.fixedRatio}>${MOBILE_MAX_FIXED_RATIO}`);
  }
}

const result = { ok: errors.length === 0, file, artifactMode, svgCount, accessibleSvgCount, panelCount, factCount, classificationCount, routeCount, feedbackCount, summaryCount, exampleCount, quoteCount, wordCount, exampleWordCount, quoteWordCount, minSvg, maxWords, maxExampleWords, requireClassification, requireFeedback, requireSummary, requireExample, mobile, errors };
process.stdout.write(`${JSON.stringify(result)}\n`);
process.exit(errors.length === 0 ? 0 : 1);

/** 브라우저 안에서 도는 측정 — 가로 넘침 · SVG 글자의 렌더 크기 · 화면을 덮는 고정/sticky 요소 높이. */
function probeSource() {
  return `(() => {
    const vw = innerWidth, vh = innerHeight;
    const shown = (el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0; };
    let min = Infinity, sample = "", count = 0, zoomed = 0;
    const measureTexts = (root, skipZoom) => {
      for (const el of root.querySelectorAll("svg text, svg tspan")) {
        if (skipZoom && el.closest("svg[data-eli5-zoom]")) continue;
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own || !shown(el)) continue;
        const box = el.getBoundingClientRect(); const ctm = el.getScreenCTM();
        if (!ctm || (!box.width && !box.height)) continue;
        const px = parseFloat(getComputedStyle(el).fontSize) * Math.hypot(ctm.a, ctm.b);
        count++; if (px < min) { min = px; sample = el.textContent.trim().slice(0, 30); }
      }
    };
    measureTexts(document, true);
    // 「눌러서 크게 보기」가 붙은 그림은 본문에서는 전체 모양만 보인다 — 읽는 건 크게 연 화면이라 거기서 잰다.
    if (window.__eli5Zoom) {
      for (const svg of document.querySelectorAll("svg[data-eli5-zoom]")) {
        window.__eli5Zoom.open(svg); zoomed++;
        const layer = document.querySelector(".eli5-zoom-layer");
        if (layer) measureTexts(layer, false);
        window.__eli5Zoom.close();
      }
    }
    const fixed = [];
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      if (!shown(el) || cs.pointerEvents === "none") continue;
      if (fixed.some((f) => f.el.contains(el))) continue;
      const r = el.getBoundingClientRect();
      const h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      if (h > 0 && w > 0) fixed.push({ el, h, name: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") });
    }
    const fixedPx = Math.round(fixed.reduce((s, f) => s + f.h, 0));
    return JSON.stringify({ viewport: vw + "x" + vh, overflowPx: Math.max(0, document.documentElement.scrollWidth - vw),
      svgTextCount: count, svgZoomed: zoomed, svgMinFontPx: count ? Math.round(min * 10) / 10 : null, svgMinSample: sample,
      fixedPx, fixedRatio: Math.round(fixedPx / vh * 100) / 100, fixed: fixed.map((f) => f.name + ":" + Math.round(f.h)) });
  })()`;
}

/** agent-browser 로 파일을 열고 맨 위·중간(고정 요소는 스크롤해야 붙는다) 두 번 잰다. 세션은 이 실행 전용이고 끝나면 닫는다. */
function measureInBrowser(path, width, height) {
  if (!(width > 0 && height > 0)) return { error: "viewport_format" };
  const env = { ...process.env, AGENT_BROWSER_SESSION: `eli5-verify-${process.pid}` };
  const run = (...args) => spawnSync("agent-browser", args, { encoding: "utf8", env, timeout: 60_000 });
  const parse = (out) => {
    const text = String(out.stdout || "").replace(/\u001b\[[0-9;]*m/g, "").trim();
    const value = JSON.parse(text);
    return typeof value === "string" ? JSON.parse(value) : value;
  };
  try {
    const first = run("set", "viewport", String(width), String(height));
    if (first.error || first.status !== 0) return { error: "agent_browser_missing" };
    if (run("open", pathToFileURL(path).href).status !== 0) return { error: "open_failed" };
    run("wait", "400");
    const top = parse(run("eval", probeSource()));
    run("eval", "window.scrollTo(0, Math.min(document.documentElement.scrollHeight / 3, 1500)); 1");
    run("wait", "400");
    const middle = parse(run("eval", probeSource()));
    // 글자·넘침은 맨 위에서, 고정 요소는 둘 중 더 많이 덮는 쪽으로 판정한다.
    const worse = middle.fixedPx > top.fixedPx ? middle : top;
    return { ...top, fixedPx: worse.fixedPx, fixedRatio: worse.fixedRatio, fixed: worse.fixed };
  } catch (error) {
    return { error: "probe_failed:" + String(error.message).slice(0, 60) };
  } finally {
    run("close");
  }
}
