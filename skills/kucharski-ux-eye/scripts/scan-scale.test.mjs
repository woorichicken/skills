// node --test scan-scale.test.mjs
// 이 스크립트는 래칫 게이트로도 쓰인다. 판정이 틀리면 그 뒤가 전부 무효라 테스트를 붙인다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  baseUtility, scanText, nearPairs, readTheme, scanFiles, baselineOf, ratchetViolations, toPx, TOKEN_PATH,
} from './scan-scale.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const pxs = (list) => list.map((x) => x.px);

test('변형 접두사를 떼되 대괄호 안의 콜론은 건드리지 않는다', () => {
  assert.equal(baseUtility('md:text-sm'), 'text-sm');
  assert.equal(baseUtility('max-md:[&_tbody_td:first-child]:text-[12px]'), 'text-[12px]');
  assert.equal(baseUtility('!text-xs'), 'text-xs');
});

test('text-* 중 색·정렬은 글자 크기로 세지 않는다', () => {
  const r = scanText('<p className="text-[13px] text-xs text-ink text-center text-muted text-sm/6">');
  assert.deepEqual(pxs(r.font).sort(), [12, 13, 14].sort());
});

test('rem 은 16 기준 px 로 바꾸고 색 대괄호는 hex 로 분류한다', () => {
  assert.equal(toPx('0.875rem'), 14);
  const r = scanText('<b className="text-[0.75rem] text-[#333]">');
  assert.deepEqual(pxs(r.font), [12]);
  assert.deepEqual(r.hex.map((h) => h.value), ['#333']);
});

test('테마 토큰이 기본값을 이긴다 (text-<name>, rounded-sm 재정의)', () => {
  const theme = readTheme('@theme { --text-body: 13px; --text-body--line-height: 1.5; --radius-sm: 6px; --radius-ds: 10px; }');
  assert.deepEqual(theme.text, { body: 13 });
  assert.deepEqual(theme.radius, { sm: 6, ds: 10 });
  const r = scanText('<div className="text-body rounded-sm rounded-ds rounded-lg rounded-[3px] rounded-full">', { theme });
  assert.deepEqual(pxs(r.font), [13]);
  assert.deepEqual(pxs(r.radius), [6, 10, 8, 3, 'full']);
  assert.equal(r.radius.filter((x) => x.arbitrary).length, 1);
});

test('간격: 스케일 값은 ×4, 대괄호는 임의값으로 표시', () => {
  const r = scanText('<div className="p-3 px-[18px] gap-1.5 -mt-2 py-px">');
  const byVia = Object.fromEntries(r.spacing.map((s) => [s.via, s]));
  assert.equal(byVia['p-3'].px, 12);
  assert.equal(byVia['px-[18px]'].px, 18);
  assert.equal(byVia['px-[18px]'].arbitrary, true);
  assert.equal(byVia['gap-1.5'].px, 6);
  assert.equal(byVia['-mt-2'].px, 8);
  assert.equal(byVia['py-px'].px, 1);
});

test('코드 본문의 "#310" 같은 글자는 색으로 세지 않는다', () => {
  const r = scanText("const note = '이슈 #310 참고'; const c = '#fff';");
  assert.deepEqual(r.hex.map((h) => h.value), ['#fff']);
});

test('CSS 선언과 JSX 인라인 스타일도 센다. 토큰 정의 줄의 hex 는 원본이라 세지 않는다', () => {
  const css = scanText('.a { font-size: 11px; border-radius: 4px; color: #123456; }\n:root { --x: #abcdef; }', { isCss: true });
  assert.deepEqual(pxs(css.font), [11]);
  assert.deepEqual(pxs(css.radius), [4]);
  assert.deepEqual(css.hex.map((h) => h.value), ['#123456']);
  const jsx = scanText('<span style={{ fontSize: 12, borderRadius: "8px" }} />');
  assert.deepEqual(pxs(jsx.font), [12]);
  assert.deepEqual(pxs(jsx.radius), [8]);
});

test('주석 속 클래스 이름은 세지 않고, URL 의 // 는 주석으로 오인하지 않는다', () => {
  const src = [
    '/* --radius-ds → rounded-ds, 예전엔 text-[21px] */',
    '{/* text-[11px] 는 옛 값 */}',
    '// text-[9px] 한 줄 주석',
    '<a href="https://x.dev" className="text-sm rounded-lg" />',
  ].join('\n');
  const r = scanText(src);
  assert.deepEqual(pxs(r.font), [14]);
  assert.deepEqual(pxs(r.radius), [8]);
});

test('CSS 는 @apply 줄의 클래스만 유틸리티로 본다', () => {
  const r = scanText('/* rounded-ds 설명 */\n.x { @apply text-xs; }\n.y { font-size: 13px; }', { isCss: true });
  assert.deepEqual(pxs(r.font).sort(), [12, 13]);
  assert.deepEqual(r.radius, []);
});

test('0.5px 이하로 붙은 쌍을 찾는다', () => {
  assert.deepEqual(nearPairs([11, 11.5, 12, 12.5, 13, 14, 20]), [[11, 11.5], [11.5, 12], [12, 12.5], [12.5, 13]]);
  assert.deepEqual(nearPairs([12, 14, 20]), []);
});

test('토큰 원본 경로(tokens/·tokens.ts·theme.ts)는 hex 가 있어도 위반이 아니다', () => {
  assert.equal(TOKEN_PATH.test('packages/tokens/src/index.ts'), true);
  assert.equal(TOKEN_PATH.test('src/styles/tokens.css'), true);
  assert.equal(TOKEN_PATH.test('src/theme.ts'), true);
  assert.equal(TOKEN_PATH.test('src/screens/Tokenizer.tsx'), false);
  assert.equal(TOKEN_PATH.test('src/screens/Work.tsx'), false);
});

test('파일 집계 + 래칫: 늘면 위반, 같거나 줄면 통과', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ux-scale-'));
  mkdirSync(path.join(dir, 'src'));
  writeFileSync(path.join(dir, 'src', 'tokens.css'), '@theme { --radius-ds: 10px; --color-ink: #0d0d0d; }');
  writeFileSync(path.join(dir, 'src', 'A.tsx'), '<p className="text-[13px] text-[13.5px] rounded-ds p-[18px]" />');
  writeFileSync(path.join(dir, 'src', 'A.test.tsx'), '<p className="text-[99px]" />');
  const r = scanFiles([path.join(dir, 'src', 'tokens.css'), path.join(dir, 'src', 'A.tsx'), path.join(dir, 'src', 'A.test.tsx')]);
  assert.deepEqual(pxs(r.fontSizes), [13, 13.5], '테스트 파일은 세지 않는다');
  assert.deepEqual(r.nearFontPairs, [[13, 13.5]]);
  assert.equal(r.hex.length, 0, '토큰 파일의 hex 는 세지 않는다');
  assert.equal(r.spacing.arbitrary[0].offGrid, true);
  const base = baselineOf(r);
  assert.deepEqual(ratchetViolations(base, base), []);
  assert.deepEqual(ratchetViolations({ ...base, fontSizes: 3 }, base), [{ key: 'fontSizes', baseline: 2, current: 3 }]);
  assert.deepEqual(ratchetViolations({ ...base, fontSizes: 1 }, base), []);
});

test('CLI: --max-font-sizes 초과는 exit 1, --baseline 이하면 exit 0', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ux-scale-cli-'));
  writeFileSync(path.join(dir, 'A.tsx'), '<p className="text-xs text-sm text-lg" />');
  const bin = path.join(HERE, 'scan-scale.mjs');
  const over = spawnSync(process.execPath, [bin, dir, '--max-font-sizes', '2'], { encoding: 'utf8' });
  assert.equal(over.status, 1, over.stderr);
  const bl = path.join(dir, 'bl.json');
  const write = spawnSync(process.execPath, [bin, dir, '--write-baseline', bl], { encoding: 'utf8' });
  assert.equal(write.status, 0, write.stderr);
  const same = spawnSync(process.execPath, [bin, dir, '--baseline', bl], { encoding: 'utf8' });
  assert.equal(same.status, 0, same.stderr);
  writeFileSync(path.join(dir, 'B.tsx'), '<p className="text-[15px]" />');
  const grew = spawnSync(process.execPath, [bin, dir, '--baseline', bl], { encoding: 'utf8' });
  assert.equal(grew.status, 1, grew.stderr);
  const usage = spawnSync(process.execPath, [bin], { encoding: 'utf8' });
  assert.equal(usage.status, 2);
});
