#!/usr/bin/env node
/**
 * 코드에 적힌 글자 크기·모서리·간격·색을 세어 "기본값을 안 바꾼 흔적"을 숫자로 낸다.
 * (쿠차르스키 렌즈 8·9·10 — 일관성)
 *
 *   node scan-scale.mjs apps/web/src packages/ui/src
 *   node scan-scale.mjs src --json > scale.json
 *   node scan-scale.mjs src --max-font-sizes 6            # 넘으면 exit 1
 *   node scan-scale.mjs src --write-baseline .ux-scale.json
 *   node scan-scale.mjs src --baseline .ux-scale.json     # 늘어나면 exit 1 (래칫)
 *
 * 왜 스크립트인가: "글자 크기가 제각각인지 봐 줘" 를 눈으로 하면 매번 다른 답이 나온다.
 * 세면 한 번 맞으면 계속 맞고, 틀리면 항상 틀려서 고칠 수 있다.
 *
 * 보는 것: Tailwind 클래스(`text-[13px]`·`text-sm`·`rounded-lg`·`p-[18px]`), 테마 토큰
 * (`@theme` 의 `--text-*`·`--radius-*`), CSS 선언(`font-size`·`border-radius`), JSX 인라인
 * 스타일(`fontSize: 12`), 토큰 파일 밖의 hex 색.
 * 못 보는 것: 문자열을 조립해 만든 클래스, CSS-in-JS 런타임 값 → `audit-dom.mjs` 로 교차 확인한다.
 *
 * exit: 0 통과 · 1 한도/래칫 위반 · 2 사용법 오류
 */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CODE_EXT = new Set(['.tsx', '.jsx', '.ts', '.js', '.mjs', '.vue', '.svelte', '.html', '.astro']);
const CSS_EXT = new Set(['.css', '.scss', '.pcss']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.next', '.turbo', 'coverage', '.git', 'public', 'test-results']);

/** Tailwind v4 기본값(px). 테마가 같은 이름을 정의하면 그 값이 이긴다. */
const TW_TEXT = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48, '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128 };
const TW_RADIUS = { none: 0, xs: 2, sm: 4, DEFAULT: 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, '4xl': 32, full: 'full' };
/** `text-*` 중 크기가 아닌 것. 이걸 크기로 세면 색·정렬이 글자 크기 종류로 둔갑한다. */
const TEXT_NON_SIZE = /^(left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|inherit|current|transparent)$/;
const SPACING_PREFIX = /^-?(space-x|space-y|gap-x|gap-y|gap|px|py|pt|pr|pb|pl|ps|pe|p|mx|my|mt|mr|mb|ml|ms|me|m)-(.+)$/;

/** 길이 문자열 → px. rem/em 은 16 기준(근사). 길이가 아니면 null. */
export function toPx(raw) {
  const s = String(raw).trim();
  const m = s.match(/^(-?\d*\.?\d+)(px|rem|em)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (m[2] === 'rem' || m[2] === 'em') return round(n * 16);
  return round(n);
}
const round = (n) => Math.round(n * 100) / 100;

/**
 * 변형 접두사(`md:`·`hover:`·`max-md:[&_td:first-child]:`)를 떼고 유틸리티만 남긴다.
 * 대괄호 안의 콜론은 접두사 구분자가 아니므로 깊이를 세며 마지막 콜론을 찾는다.
 */
export function baseUtility(token) {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === '[') depth++;
    else if (c === ']') depth = Math.max(0, depth - 1);
    else if (c === ':' && depth === 0) last = i;
  }
  return token.slice(last + 1).replace(/^!/, '').replace(/!$/, '');
}

/** CSS 에서 `@theme`/`:root` 의 `--text-*`·`--radius-*` 를 뽑는다. `--text-x--line-height` 는 제외. */
export function readTheme(cssText) {
  const text = {};
  const radius = {};
  for (const m of cssText.matchAll(/--text-([a-z0-9-]+?)\s*:\s*([^;]+);/gi)) {
    if (m[1].includes('--')) continue;
    const px = toPx(m[2]);
    if (px !== null) text[m[1]] = px;
  }
  for (const m of cssText.matchAll(/--radius-([a-z0-9-]+?)\s*:\s*([^;]+);/gi)) {
    const px = toPx(m[2]);
    if (px !== null) radius[m[1]] = px;
  }
  return { text, radius };
}

function bump(map, key, via) {
  const cur = map.get(key) ?? { count: 0, via: {} };
  cur.count++;
  cur.via[via] = (cur.via[via] ?? 0) + 1;
  map.set(key, cur);
}

/**
 * 주석을 공백으로 바꾼다(줄 번호는 유지). 설명 문구에 적힌 `rounded-ds` 같은 클래스 이름을
 * 사용 횟수로 세지 않기 위해서다. `//` 는 앞이 공백·줄머리일 때만 주석으로 본다 — URL 의
 * `https://` 를 주석으로 오인해 그 줄 뒤쪽 클래스를 날리지 않으려고.
 */
export function stripComments(content) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  return content
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[\s;{}])\/\/[^\n]*/g, (m, lead) => lead + blank(m.slice(lead.length)));
}

/** 한 파일 내용 → 발견 목록. 순수 함수라 테스트가 파일 없이 부른다. */
export function scanText(content, { file = '<text>', theme = { text: {}, radius: {} }, isCss = false, isTokenFile = false } = {}) {
  const found = { font: [], radius: [], spacing: [], hex: [] };
  const lines = stripComments(content).split('\n');

  // 1) 클래스 토큰 — 따옴표·공백·괄호로 자른 조각을 전부 유틸리티 후보로 본다.
  //    CSS 파일에서는 `@apply` 줄만 본다(나머지는 선언이라 2번에서 센다).
  for (const [i, line] of lines.entries()) {
    if (isCss && !line.includes('@apply')) continue;
    for (const tok of line.split(/[\s"'`{}()<>,;=]+/)) {
      if (!tok || tok.length > 120) continue;
      const u = baseUtility(tok);
      let m;
      if ((m = u.match(/^text-(\[[^\]]+\]|[a-z0-9-]+)(?:\/\S+)?$/))) {
        const v = m[1];
        if (v.startsWith('[')) {
          const inner = v.slice(1, -1).replace(/^length:/, '');
          const px = toPx(inner);
          if (px !== null) found.font.push({ px, via: u, file, line: i + 1 });
          else if (/^#[0-9a-f]{3,8}$/i.test(inner) && !isTokenFile) found.hex.push({ value: inner, file, line: i + 1 });
        } else if (theme.text[v] !== undefined) {
          found.font.push({ px: theme.text[v], via: u, file, line: i + 1 });
        } else if (TW_TEXT[v] !== undefined && !TEXT_NON_SIZE.test(v)) {
          found.font.push({ px: TW_TEXT[v], via: u, file, line: i + 1 });
        }
        continue;
      }
      if ((m = u.match(/^rounded(?:-(?:s|e|t|r|b|l|ss|se|ee|es|tl|tr|br|bl))?(?:-(\[[^\]]+\]|[a-z0-9]+))?$/))) {
        const v = m[1] ?? 'DEFAULT';
        let px = null;
        if (v.startsWith('[')) px = toPx(v.slice(1, -1));
        else if (theme.radius[v] !== undefined) px = theme.radius[v];
        else if (v === 'DEFAULT' && theme.radius.sm !== undefined) px = theme.radius.sm;
        else if (TW_RADIUS[v] !== undefined) px = TW_RADIUS[v];
        if (px !== null) found.radius.push({ px, via: u, arbitrary: v.startsWith('['), file, line: i + 1 });
        continue;
      }
      if ((m = u.match(SPACING_PREFIX))) {
        const v = m[2];
        let px = null;
        let arbitrary = false;
        if (v.startsWith('[')) { px = toPx(v.slice(1, -1)); arbitrary = true; }
        else if (v === 'px') px = 1;
        else if (/^\d+(\.5)?$/.test(v)) px = round(Number(v) * 4);
        if (px !== null) found.spacing.push({ px: Math.abs(px), via: u, arbitrary, file, line: i + 1 });
        continue;
      }
      if ((m = u.match(/^[a-z-]+-\[(#[0-9a-f]{3,8})\]$/i)) && !isTokenFile) {
        found.hex.push({ value: m[1], file, line: i + 1 });
      }
    }
  }

  // 2) CSS 선언·JSX 인라인 스타일
  for (const [i, line] of lines.entries()) {
    const fs = line.match(/(?:font-size\s*:|fontSize\s*:)\s*['"]?([\d.]+(?:px|rem|em)?)['"]?/);
    if (fs) {
      const px = toPx(/\d$/.test(fs[1]) ? `${fs[1]}px` : fs[1]);
      if (px !== null) found.font.push({ px, via: isCss ? 'font-size' : 'fontSize', file, line: i + 1 });
    }
    const br = line.match(/(?:border-radius\s*:|borderRadius\s*:)\s*['"]?([\d.]+(?:px|rem|em)?)['"]?/);
    if (br) {
      const px = toPx(/\d$/.test(br[1]) ? `${br[1]}px` : br[1]);
      if (px !== null) found.radius.push({ px, via: isCss ? 'border-radius' : 'borderRadius', arbitrary: true, file, line: i + 1 });
    }
    if (isTokenFile) continue;
    if (isCss) {
      // 토큰 정의(`--x: #hex`)는 원본이라 세지 않는다. 한 줄에 여러 개 있어도 그 조각만 지운다.
      const withoutDefs = line.replace(/--[\w-]+\s*:[^;]*;?/g, '');
      for (const h of withoutDefs.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) found.hex.push({ value: h[0], file, line: i + 1 });
    } else {
      // 코드에서는 **문자열 전체가 색**인 경우만 센다 — "이슈 #310" 같은 본문을 색으로 세지 않는다.
      for (const h of line.matchAll(/['"`](#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8})['"`]/g)) {
        found.hex.push({ value: h[1], file, line: i + 1 });
      }
    }
  }
  return found;
}

/** 0.5px 이하로 붙은 크기 쌍. 사람 눈으로 구분이 안 되니 위계가 아니라 흔적이다. */
export function nearPairs(pxList, maxGap = 0.5) {
  const sorted = [...new Set(pxList.filter((p) => typeof p === 'number'))].sort((a, b) => a - b);
  const pairs = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] <= maxGap) pairs.push([sorted[i - 1], sorted[i]]);
  }
  return pairs;
}

function walk(target, out) {
  const st = statSync(target);
  if (st.isFile()) { out.push(target); return; }
  for (const name of readdirSync(target)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
    walk(path.join(target, name), out);
  }
}

/**
 * 토큰 원본처럼 보이는 경로. 값이 정의되는 곳이라 hex 가 있는 게 정상이다.
 * CSS 만 보면 `packages/tokens/src/index.ts` 같은 TS 미러가 "토큰 밖 hex" 로 잡힌다(실측).
 */
export const TOKEN_PATH = /(^|[\\/])(design-)?tokens?([\\/]|\.[a-z]+$)|(^|[\\/])theme\.[a-z]+$/i;

/** 파일 목록 → 집계. */
export function scanFiles(files) {
  const cssFiles = files.filter((f) => CSS_EXT.has(path.extname(f)));
  const theme = { text: {}, radius: {} };
  const tokenFiles = new Set(files.filter((f) => TOKEN_PATH.test(f)));
  for (const f of cssFiles) {
    const txt = readFileSync(f, 'utf8');
    if (/@theme\b/.test(txt)) tokenFiles.add(f);
    const t = readTheme(txt);
    Object.assign(theme.text, t.text);
    Object.assign(theme.radius, t.radius);
  }
  const font = new Map();
  const radius = new Map();
  const spacing = new Map();
  const hex = [];
  let scanned = 0;
  for (const f of files) {
    const ext = path.extname(f);
    if (!CODE_EXT.has(ext) && !CSS_EXT.has(ext)) continue;
    if (/\.(test|spec)\.[jt]sx?$/.test(f) || /\.d\.ts$/.test(f)) continue;
    scanned++;
    const r = scanText(readFileSync(f, 'utf8'), { file: f, theme, isCss: CSS_EXT.has(ext), isTokenFile: tokenFiles.has(f) });
    for (const x of r.font) bump(font, x.px, x.via);
    for (const x of r.radius) bump(radius, x.px, x.via);
    for (const x of r.spacing) bump(spacing, `${x.px}|${x.arbitrary ? 'a' : 's'}`, x.via);
    hex.push(...r.hex);
  }
  const sortPx = (a, b) => (a.px === 'full' ? 1 : b.px === 'full' ? -1 : a.px - b.px);
  const fontSizes = [...font].map(([px, v]) => ({ px, count: v.count, via: v.via })).sort(sortPx);
  const radii = [...radius].map(([px, v]) => ({ px, count: v.count, via: v.via })).sort(sortPx);
  const spacingRows = [...spacing].map(([k, v]) => {
    const [px, kind] = k.split('|');
    return { px: Number(px), arbitrary: kind === 'a', count: v.count, via: v.via };
  }).sort((a, b) => a.px - b.px);
  const arbitrarySpacing = spacingRows.filter((s) => s.arbitrary);
  return {
    scanned: { files: scanned },
    theme,
    fontSizes,
    nearFontPairs: nearPairs(fontSizes.map((f) => f.px)),
    arbitraryFontSizeUses: fontSizes.reduce((n, f) => n + Object.entries(f.via).filter(([k]) => k.includes('[')).reduce((s, [, c]) => s + c, 0), 0),
    radii,
    spacing: {
      distinct: new Set(spacingRows.map((s) => s.px)).size,
      arbitrary: arbitrarySpacing.map((s) => ({ px: s.px, count: s.count, offGrid: s.px % 4 !== 0, via: s.via })),
      arbitraryUses: arbitrarySpacing.reduce((n, s) => n + s.count, 0),
    },
    hex,
  };
}

/** 래칫 비교에 쓰는 숫자만. 늘면 안 되는 것들이다. */
export function baselineOf(result) {
  return {
    fontSizes: result.fontSizes.length,
    arbitraryFontSizeUses: result.arbitraryFontSizeUses,
    radii: result.radii.length,
    arbitrarySpacingUses: result.spacing.arbitraryUses,
    hex: result.hex.length,
  };
}

/** 늘어난 항목 목록. 비어 있으면 통과. */
export function ratchetViolations(current, baseline) {
  return Object.keys(current)
    .filter((k) => typeof baseline[k] === 'number' && current[k] > baseline[k])
    .map((k) => ({ key: k, baseline: baseline[k], current: current[k] }));
}

function fmtPx(px) { return px === 'full' ? 'full' : `${px}`; }

export function summarize(r) {
  const out = [];
  out.push(`파일 ${r.scanned.files}개를 봤다.`);
  out.push(`글자 크기 ${r.fontSizes.length}종: ${r.fontSizes.map((f) => `${fmtPx(f.px)}px(${f.count})`).join(' · ')}`);
  if (r.nearFontPairs.length > 0) {
    out.push(`  0.5px 이하로 붙은 쌍: ${r.nearFontPairs.map(([a, b]) => `${a}/${b}`).join(', ')} ← 눈으로 구분 안 됨 = 위계가 아니라 흔적`);
  }
  out.push(`  임의값(text-[..]) 사용 ${r.arbitraryFontSizeUses}회`);
  out.push(`모서리 ${r.radii.length}종: ${r.radii.map((x) => `${fmtPx(x.px)}${x.px === 'full' ? '' : 'px'}(${x.count})`).join(' · ')}`);
  const off = r.spacing.arbitrary.filter((s) => s.offGrid);
  out.push(`간격 ${r.spacing.distinct}종 · 임의값 ${r.spacing.arbitrary.length}종(${r.spacing.arbitraryUses}회)` +
    (off.length ? ` · 4px 격자 밖: ${off.map((s) => `${s.px}px(${s.count})`).join(' ')}` : ''));
  out.push(`토큰 밖 hex 색: ${r.hex.length}곳${r.hex.length ? ' — ' + r.hex.slice(0, 5).map((h) => `${path.basename(h.file)}:${h.line} ${h.value}`).join(', ') : ''}`);
  const themeText = Object.keys(r.theme.text);
  out.push(`테마 글자 크기 토큰: ${themeText.length ? themeText.map((k) => `${k}=${r.theme.text[k]}`).join(' ') : '없음'}`);
  return out.join('\n');
}

function main(argv) {
  const args = argv.slice(2);
  const flag = (name) => args.includes(`--${name}`);
  const opt = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const valued = new Set(['max-font-sizes', 'baseline', 'write-baseline']);
  const targets = args.filter((a, i) => !a.startsWith('--') && !valued.has((args[i - 1] ?? '').replace(/^--/, '')));
  if (targets.length === 0) {
    process.stderr.write('usage: scan-scale.mjs <dir|file>... [--json] [--max-font-sizes N] [--baseline f] [--write-baseline f]\n');
    return 2;
  }
  const files = [];
  for (const t of targets) {
    if (!existsSync(t)) { process.stderr.write(`없는 경로: ${t}\n`); return 2; }
    walk(t, files);
  }
  const result = scanFiles(files);
  const base = baselineOf(result);
  if (flag('json')) process.stdout.write(JSON.stringify({ ...result, baseline: base }, null, 2) + '\n');
  else process.stdout.write(summarize(result) + '\n');

  let code = 0;
  const max = opt('max-font-sizes');
  if (max !== undefined && result.fontSizes.length > Number(max)) {
    process.stderr.write(`✗ 글자 크기 ${result.fontSizes.length}종 > 한도 ${max}\n`);
    code = 1;
  }
  const wb = opt('write-baseline');
  if (wb) {
    writeFileSync(wb, JSON.stringify(base, null, 2) + '\n');
    process.stderr.write(`기준선 저장: ${wb}\n`);
  }
  const bl = opt('baseline');
  if (bl) {
    const v = ratchetViolations(base, JSON.parse(readFileSync(bl, 'utf8')));
    if (v.length) {
      process.stderr.write(`✗ 기준선보다 늘었다: ${v.map((x) => `${x.key} ${x.baseline}→${x.current}`).join(', ')}\n`);
      code = 1;
    } else {
      process.stderr.write('✓ 기준선 이하\n');
    }
  }
  return code;
}

// 스킬은 심링크(~/.claude/skills → ~/skills/macbook-cc)로 불린다. node 는 메인 모듈의 심링크를
// 풀어서 import.meta.url 을 만들기 때문에, argv[1] 을 그대로 비교하면 직접 실행을 못 알아본다.
const invokedDirectly = process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) process.exit(main(process.argv));
