#!/usr/bin/env node
// stack-diagram 으로 빌드한 로고 구조도(한 파일 HTML)를 eli5 문서의 자리 표시(`data-eli5-stack`)에 넣는다.
//
// 왜 iframe srcdoc 인가: 구조도는 `* { margin:0 }` · `body` · `h1` 같은 전역 스타일을 가진 완성 문서다.
// eli5 문서에 그대로 붙이면 두 스타일이 서로 덮는다. srcdoc 은 스타일을 가두고, 아이콘·글꼴이 이미 data URI 라
// 네트워크도 필요 없다(2026-11-11 실측).
//
// 넣으면서 두 가지를 같이 한다.
//   - 구조도 안: 화면이 700px 이상이면 캔버스를 칸 폭에 맞춰 줄이고(zoom), 폰에서는 원래 크기로 두고 옆으로 밀게 한다.
//     폰에서 줄이면 1140px 캔버스 글자가 5px 대가 된다 — eli5 의 11px 기준을 못 넘는다.
//   - eli5 쪽: iframe 높이를 내용 높이에 맞춘다(같은 출처 srcdoc 이라 읽을 수 있다).
//
// 사용법: node embed-stack.mjs <eli5.html> <stack.html>
//   eli5.html 안에 `<div data-eli5-stack></div>` 자리가 있어야 한다(처음). 다시 돌리면 표시 사이를 새 구조도로 바꾼다(멱등).
// 종료코드: 0 넣음 · 1 자리 표시 없음 · 2 사용법 오류
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const START = "<!-- eli5:stack:start -->";
const END = "<!-- eli5:stack:end -->";
const FIT_MARK = "<!-- eli5:stack-fit -->";
const PLACEHOLDER = /<div\b[^>]*\bdata-eli5-stack\b[^>]*>\s*<\/div>/;

const FIT = `${FIT_MARK}
<style>body{padding:16px 16px 24px}</style>
<script>
function eli5FitCanvas(){var c=document.querySelector('.canvas'),s=document.querySelector('.scroller');if(!c||!s)return;
var full=c.offsetWidth,w=s.clientWidth;c.style.zoom=(innerWidth>=700&&w<full)?(w/full):1;}
addEventListener('resize',eli5FitCanvas);addEventListener('load',eli5FitCanvas);
</script>`;

const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function addFit(stackHtml) {
  if (stackHtml.includes(FIT_MARK)) return stackHtml;
  if (!stackHtml.includes("</body>")) throw new Error("구조도 HTML 에 </body> 가 없다 — build.py 결과인지 본다");
  return stackHtml.replace("</body>", `${FIT}\n</body>`);
}

export function block(stackHtml, title) {
  const id = "eli5StackFrame";
  return `${START}
<div class="eli5-stack" data-eli5-stack>
<style>.eli5-stack{overflow:hidden;border:1px solid var(--line,#d9dee6);border-radius:12px;margin:8px 0 14px}
.eli5-stack iframe{display:block;width:100%;height:900px;border:0}</style>
<iframe id="${id}" title="${escapeAttr(title)}" srcdoc="${escapeAttr(addFit(stackHtml))}"></iframe>
</div>
<script>
(function(){var f=document.getElementById('${id}');if(!f)return;
function h(){try{var d=f.contentDocument;if(d&&d.documentElement){f.style.height=(d.documentElement.scrollHeight+4)+'px';}}catch(e){}}
f.addEventListener('load',function(){h();setTimeout(h,300);});addEventListener('resize',function(){setTimeout(h,150);});})();
</script>
${END}`;
}

export function embed(eli5Html, stackHtml) {
  const title = (stackHtml.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "구조도").trim();
  const b = block(stackHtml, `${title} — 공식 로고 구조도`);
  const s = eli5Html.indexOf(START);
  const e = eli5Html.indexOf(END);
  if (s >= 0 && e > s) return { html: eli5Html.slice(0, s) + b + eli5Html.slice(e + END.length), mode: "replaced" };
  if (PLACEHOLDER.test(eli5Html)) return { html: eli5Html.replace(PLACEHOLDER, () => b), mode: "inserted" };
  return { html: null, mode: "missing" };
}

function main() {
  const [eli5Path, stackPath] = process.argv.slice(2);
  if (!eli5Path || !stackPath) {
    console.error("사용법: node embed-stack.mjs <eli5.html> <stack.html>");
    process.exit(2);
  }
  const { html, mode } = embed(readFileSync(eli5Path, "utf8"), readFileSync(stackPath, "utf8"));
  if (mode === "missing") {
    console.error(`자리 표시가 없다 — 큰 그림 패널에 <div data-eli5-stack></div> 를 넣고 다시 돌린다: ${eli5Path}`);
    process.exit(1);
  }
  writeFileSync(eli5Path, html);
  console.log(`${mode === "inserted" ? "넣음" : "바꿈"} ${eli5Path} (${Math.round(html.length / 1024)} KB)`);
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) main();
