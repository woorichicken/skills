#!/usr/bin/env node
/**
 * 렌더된 화면을 재고 찍는다 — 쿠차르스키 렌즈 측정 + before/after 캡처를 한 번에.
 *
 *   node audit-dom.mjs --base http://127.0.0.1:8788 --pages /work,성과=/analytics \
 *     --out ux-eye --label before [--viewport 1440x900,390x844] [--setup setup.mjs] \
 *     [--wait 800] [--ignore "#feedback-root,aside"]
 *
 * 쪽마다 두 파일을 낸다(스크립트 소유 — 다시 돌리면 덮어쓴다):
 *   <out>/<label>-<slug>-<w>.png           전체 페이지 캡처 (before-after-review 입력)
 *   <out>/<label>-<slug>-<w>.metrics.json  dom-probe 결과
 * 사람·모델이 쓰는 보고서(report.md)는 여기서 절대 건드리지 않는다.
 *
 * --setup: 로그인·씨앗 데이터를 만드는 모듈. `export default async ({ page, context, baseURL }) => {}`.
 *          저장소마다 다르므로 스킬이 아니라 그 저장소가 들고 있는다. 객체를 돌려주면 그 값으로
 *          경로의 `{이름}` 을 채운다 — `검토실=/content/{contentId}/revisions/1`.
 *
 * 측정 도구이지 게이트가 아니다 — 페이지가 안 열리면 exit 1, 그 밖에는 0.
 * 게이트는 scan-scale.mjs --baseline(래칫)이 맡는다.
 */
import { readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[key] = true;
    else { args[key] = next; i++; }
  }
  return args;
}

/** `/work,성과=/analytics` → [{ name:'work', path:'/work' }, { name:'성과', path:'/analytics' }] */
export function parsePages(raw) {
  return String(raw).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const eq = s.indexOf('=');
    const p = eq >= 0 ? s.slice(eq + 1) : s;
    const name = eq >= 0 ? s.slice(0, eq) : (p.replace(/^\//, '').replace(/[/?&=]+/g, '-') || 'root');
    return { name, path: p };
  });
}

/**
 * 경로의 `{이름}` 을 setup 이 돌려준 값으로 채운다. 상세 화면(`/content/{contentId}/revisions/1`)은
 * 씨앗을 심기 전에는 ID 를 모른다 — 그래서 경로는 틀만 받고 setup 뒤에 채운다.
 * 값이 없으면 조용히 빈 경로로 가지 않고 죽는다(엉뚱한 화면을 찍지 않게).
 */
export function fillPath(p, vars) {
  return p.replace(/\{(\w+)\}/g, (_, name) => {
    if (vars == null || vars[name] === undefined || vars[name] === null) {
      throw new Error(`경로 ${p} 의 {${name}} 을 채울 값이 없다 — setup 이 { ${name} } 을 돌려줘야 한다`);
    }
    return encodeURIComponent(String(vars[name]));
  });
}

export function parseViewports(raw) {
  return String(raw || '1440x900').split(',').map((v) => {
    const [w, h] = v.split('x').map(Number);
    if (!w || !h) throw new Error(`뷰포트 형식은 1440x900: ${v}`);
    return { width: w, height: h };
  });
}

/** 파일 이름에 쓸 수 있게. 한글은 그대로 둔다(로컬 파일이라 문제없다). */
const slug = (s) => s.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '') || 'page';

/**
 * Playwright 를 **대상 저장소**에서 찾는다. 스킬이 자기 복사본을 들고 다니면 저장소의
 * 브라우저 버전과 어긋난다. 없으면 agent-browser 로 dom-probe.cjs 를 eval 하라고 알린다.
 */
async function loadChromium(cwd) {
  const req = createRequire(path.join(cwd, 'noop.js'));
  for (const name of ['@playwright/test', 'playwright', 'playwright-core']) {
    try {
      const mod = await import(pathToFileURL(req.resolve(name)).href);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return chromium;
    } catch { /* 다음 후보 */ }
  }
  return null;
}

export function summarizePage(m, name) {
  const lines = [];
  lines.push(`■ ${name}  ${m.url}  (${m.viewport.w}×${m.viewport.h})`);
  const fs = m.fontSizes.map((f) => `${f.px}`).join('/');
  lines.push(`  일관성  글자 크기 ${m.counts.fontSizes}종(${fs}) · 굵기 ${m.counts.fontWeights}종 · 모서리 ${m.counts.radii}종 · 안쪽 여백 ${m.counts.paddings}종 · 글꼴 ${m.families.map((f) => f.family).join(', ')}`);
  if (m.nearFontPairs.length) lines.push(`          0.5px 이하 쌍: ${m.nearFontPairs.map(([a, b]) => `${a}/${b}`).join(', ')}`);
  const top = m.aboveFold.top.slice(0, 4).map((t) => `"${t.text.slice(0, 18)}" ${t.size}px/${t.weight}`).join(' → ');
  lines.push(`  위계    첫 화면에서 눈이 먼저 가는 순서: ${top || '(글자 없음)'}`);
  lines.push(`          가장 큰 글자 ÷ 본문 = ${m.aboveFold.hierarchyRatio ?? '-'} (본문 ${m.aboveFold.bodySize}px)` +
    (m.cards.sameLook ? ` · 같은 모양 카드 ${m.cards.inFirstViewport}개(면적 편차 ${Math.round(m.cards.areaSpread * 100)}%)` : ''));
  lines.push(`  판단    채워진 버튼 ${m.filledButtons.length}개${m.filledButtons.length ? ': ' + m.filledButtons.map((b) => b.text || '(글자 없음)').join(', ') : ''}`);
  for (const t of m.tables) {
    lines.push(`          표 ${t.columns}칸 × ${t.rows}줄` +
      (t.rowDupes.length ? ` · 같은 줄 반복: ${t.rowDupes.map((d) => `[${d.a}]↔[${d.b}] "${d.example}" ${d.rows}/${d.of}줄`).join('; ')}` : ''));
  }
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.base || !args.pages) {
    process.stderr.write('usage: audit-dom.mjs --base <url> --pages </a,이름=/b> [--out dir] [--label before] [--viewport 1440x900,390x844] [--setup mod.mjs] [--wait ms|selector] [--ignore selector]\n');
    return 2;
  }
  const out = path.resolve(args.out || 'ux-eye');
  const label = args.label || 'now';
  const pages = parsePages(args.pages);
  const viewports = parseViewports(args.viewport);
  mkdirSync(out, { recursive: true });

  const chromium = await loadChromium(process.cwd());
  if (!chromium) {
    process.stderr.write('이 저장소에 Playwright 가 없다. 대신:\n' +
      `  agent-browser open <url> && agent-browser eval "$(cat ${path.join(HERE, 'dom-probe.cjs')}); JSON.stringify(window.__uxEye.probe())"\n`);
    return 2;
  }
  const probeSrc = readFileSync(path.join(HERE, 'dom-probe.cjs'), 'utf8');
  const browser = await chromium.launch({ headless: true });
  let failed = 0;
  try {
    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: vp, baseURL: args.base, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
      const page = await context.newPage();
      let vars = {};
      if (args.setup) {
        const mod = await import(pathToFileURL(path.resolve(args.setup)).href);
        vars = (await mod.default({ page, context, baseURL: args.base, viewport: vp })) ?? {};
      }
      for (const p of pages) {
        const target = fillPath(p.path, vars);
        const resp = await page.goto(target, { waitUntil: 'networkidle' }).catch((e) => ({ error: e }));
        if (!resp || resp.error || (typeof resp.status === 'function' && resp.status() >= 400)) {
          process.stderr.write(`✗ ${target} 열기 실패: ${resp?.error?.message ?? resp?.status?.()}\n`);
          failed++;
          continue;
        }
        if (args.wait) {
          if (/^\d+$/.test(String(args.wait))) await page.waitForTimeout(Number(args.wait));
          else await page.waitForSelector(String(args.wait), { timeout: 15000 });
        }
        await page.addScriptTag({ content: probeSrc });
        const metrics = await page.evaluate((ignore) => window.__uxEye.probe({ ignore }), args.ignore || null);
        const base = `${label}-${slug(p.name)}-${vp.width}`;
        await page.screenshot({ path: path.join(out, `${base}.png`), fullPage: true });
        writeFileSync(path.join(out, `${base}.metrics.json`), JSON.stringify({ name: p.name, label, ...metrics }, null, 2) + '\n');
        process.stdout.write(summarizePage(metrics, p.name) + `\n  → ${path.relative(process.cwd(), path.join(out, base))}.png\n\n`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return failed > 0 ? 1 : 0;
}

const invokedDirectly = process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(1); });
