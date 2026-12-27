// node --test dom-probe.test.mjs
// 브라우저 통합 검사는 Playwright 가 있는 저장소를 UX_EYE_PW_CWD 로 알려 주면 돈다.
//   UX_EYE_PW_CWD=~/Downloads/some-repo node --test dom-probe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsePages, parseViewports, fillPath } from './audit-dom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { rowDupes, tokensOf, nearPairs } = require('./dom-probe.cjs');

test('같은 줄의 서로 다른 칸에 나온 숫자 토큰을 중복 후보로 잡는다', () => {
  assert.deepEqual(rowDupes(['봄 신제품', 'v3 · 검토 대기', '예약 없음', 'v3']), [{ a: 1, b: 3, token: 'v3' }]);
  assert.deepEqual(rowDupes(['2026-09-15', '2026-09-15 09:00 종료 09:02']), [{ a: 0, b: 1, token: '2026-09-15' }]);
});

test('한 칸 안의 반복이나 숫자 없는 말은 중복이 아니다', () => {
  assert.deepEqual(rowDupes(['v3 v3', '검토 대기', '검토 대기']), []);
  assert.deepEqual(tokensOf('예약 없음 · 1 · v12 · 12건'), ['v12', '12건']);
});

test('0.5px 이하 쌍', () => {
  assert.deepEqual(nearPairs([13, 12.5, 20]), [[12.5, 13]]);
});

test('--pages 는 이름=경로 를 받고, 이름이 없으면 경로에서 만든다', () => {
  assert.deepEqual(parsePages('/work, 성과=/analytics?brand=b1, /'), [
    { name: 'work', path: '/work' },
    { name: '성과', path: '/analytics?brand=b1' },
    { name: 'root', path: '/' },
  ]);
  assert.deepEqual(parseViewports('1440x900,390x844'), [{ width: 1440, height: 900 }, { width: 390, height: 844 }]);
  assert.throws(() => parseViewports('wide'));
});

test('경로의 {이름} 은 setup 이 돌려준 값으로 채우고, 없으면 엉뚱한 화면으로 가지 않고 죽는다', () => {
  assert.equal(fillPath('/content/{contentId}/revisions/1', { contentId: 'c 1' }), '/content/c%201/revisions/1');
  assert.equal(fillPath('/work?add=source', {}), '/work?add=source');
  assert.throws(() => fillPath('/jobs/{jobId}', {}), /jobId/);
});

const PW_CWD = process.env.UX_EYE_PW_CWD;
test('브라우저에서: 같은 모양 카드·채워진 버튼·표 중복·글자 크기 종류를 잰다', { skip: !PW_CWD && 'UX_EYE_PW_CWD 없음' }, async () => {
  const req = createRequire(path.join(PW_CWD, 'noop.js'));
  // CJS 패키지를 ESM 으로 부르면 이름 붙은 export 가 default 아래로 들어간다(audit-dom.mjs 와 같은 처리).
  const mod = await import(pathToFileURL(req.resolve('@playwright/test')).href);
  const chromium = mod.chromium ?? mod.default.chromium;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    const card = '<div style="border:1px solid #ddd;border-radius:10px;width:300px;height:120px;padding:12px;display:inline-block">카드</div>';
    await page.setContent(`
      <body style="background:#fff;margin:0;font-family:sans-serif">
        <h1 style="font-size:20px;font-weight:600">작업실</h1>
        <button style="background:#111;color:#fff;border:0;border-radius:999px;padding:6px 12px">소스 추가</button>
        <button style="background:transparent;border:1px solid #ccc">도움말</button>
        ${card}${card}${card}
        <p style="font-size:12.5px">라벨</p><p style="font-size:13px">본문</p>
        <table><thead><tr><th>제목</th><th>최신 제출본</th><th>버전</th></tr></thead>
          <tbody><tr><td>A</td><td>v3 · 검토 대기</td><td>v3</td></tr><tr><td>B</td><td>v1 · 준비 중</td><td>v1</td></tr></tbody></table>
      </body>`);
    await page.addScriptTag({ content: readFileSync(path.join(HERE, 'dom-probe.cjs'), 'utf8') });
    const m = await page.evaluate(() => window.__uxEye.probe());
    assert.deepEqual(m.filledButtons.map((b) => b.text), ['소스 추가']);
    assert.equal(m.cards.inFirstViewport, 3);
    assert.equal(m.cards.sameLook, true);
    assert.deepEqual(m.nearFontPairs.filter(([a, b]) => a === 12.5 && b === 13), [[12.5, 13]]);
    assert.equal(m.tables[0].columns, 3);
    assert.deepEqual(m.tables[0].rowDupes.map((d) => [d.a, d.b, d.rows]), [['최신 제출본', '버전', 2]]);
    assert.equal(m.aboveFold.top[0].text, '작업실');
  } finally {
    await browser.close();
  }
});
