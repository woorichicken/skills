import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildDocsIndex, parseFrontmatter, renderTable } from './build-docs-index.mjs';

const MARKERS = '<!-- docs-index:start -->\n<!-- docs-index:end -->\n';

function fixture(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'curate-docs-index-'));
  for (const [relativePath, contents] of Object.entries(files)) {
    const absolutePath = path.join(root, relativePath);
    mkdirSync(path.dirname(absolutePath), { recursive: true });
    writeFileSync(absolutePath, contents);
  }
  return root;
}

function doc(fields, body = '# Doc\n') {
  const lines = Object.entries(fields).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join('\n')}\n---\n\n${body}`;
}

test('frontmatter를 파싱하고 frontmatter가 없으면 null을 준다', () => {
  assert.equal(parseFrontmatter('# Plain\n'), null);
  assert.deepEqual(parseFrontmatter('---\ndescription: 언제\nstatus: active\n---\n\n# X\n'), {
    description: '언제',
    status: 'active',
  });
  // 닫는 --- 가 없으면 frontmatter 로 보지 않는다.
  assert.equal(parseFrontmatter('---\ndescription: 언제\n'), null);
});

test('YAML 블록 스칼라(> · |) description 을 이어 붙여 읽는다', () => {
  // 스킬 SKILL.md 는 대부분 `description: >` 여러 줄이다. 한 줄로만 읽으면 인덱스 칸에
  // 기호 한 글자(`>`)만 남는다(2026-09-14 실측).
  const folded = parseFrontmatter(
    '---\nname: x\ndescription: >\n  첫 줄이다.\n  둘째 줄이다.\nstatus: active\n---\n\n# X\n',
  );
  assert.equal(folded.description, '첫 줄이다. 둘째 줄이다.');
  assert.equal(folded.status, 'active'); // 블록 뒤의 키를 먹지 않는다

  const literal = parseFrontmatter('---\ndescription: |-\n  한 줄\n\n  두 줄\n---\n');
  assert.equal(literal.description, '한 줄 두 줄'); // 빈 줄은 건너뛴다

  // 들여쓴 하위 매핑은 블록 스칼라가 아니다 — 값이 비어 있을 뿐 다음 키를 오염시키지 않는다
  const nested = parseFrontmatter('---\nmetadata:\n  author: a\ndescription: 언제\n---\n');
  assert.equal(nested.description, '언제');
});

test('description이 있는 문서만 인덱스에 오른다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'docs/api/CLAUDE.md': doc({ description: 'API를 호출할 때', status: 'active' }),
    'docs/plain.md': '# 설명 없는 문서\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = buildDocsIndex(root);
  assert.deepEqual(
    result.entries.map((entry) => entry.path),
    ['docs/api/CLAUDE.md']
  );
});

test('MDX 사이트 글의 SEO description 은 authority 가 없으면 인덱스에 오르지 않는다', (context) => {
  // Astro 가이드는 frontmatter 에 검색용 description 을 갖는다. 그대로 모으면 글 ~100개가
  // 루트 라우팅 표를 채운다(2026-10-28 실측). 라우팅 문서는 authority 를 함께 든다.
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'src/content/guides/a.mdx': '---\ntitle: A\ndescription: A sample guide\n---\n# A\n',
    'docs/guide.mdx': doc({ description: '가이드를 쓸 때', authority: '가이드 규칙', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(buildDocsIndex(root).entries.map((entry) => entry.path), ['docs/guide.mdx']);
});

test('archived와 superseded는 라우팅 대상에서 빠진다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'docs/live.md': doc({ description: '지금 쓰는 것', status: 'active' }),
    'docs/old.md': doc({ description: '옛날 것', status: 'archived' }),
    'docs/moved.md': doc({ description: '옮긴 것', status: 'superseded' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(
    buildDocsIndex(root).entries.map((entry) => entry.path),
    ['docs/live.md']
  );
});

test('마커가 없으면 파일을 쓰지 않고 실패한다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n마커 없음\n',
    'docs/api.md': doc({ description: 'API', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.throws(() => buildDocsIndex(root), /Markers not found/);
  assert.equal(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8'), '# Project\n\n마커 없음\n');
});

test('마커 바깥의 사람이 쓴 내용은 보존한다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n손으로 쓴 앞부분\n\n${MARKERS}\n손으로 쓴 뒷부분\n`,
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = buildDocsIndex(root);
  assert.match(result.content, /손으로 쓴 앞부분/);
  assert.match(result.content, /손으로 쓴 뒷부분/);
  assert.match(result.content, /API를 호출할 때/);
});

test('두 번째 실행은 변경 없음으로 판정한다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const first = buildDocsIndex(root);
  assert.equal(first.changed, true);
  writeFileSync(path.join(root, 'CLAUDE.md'), first.content);
  assert.equal(buildDocsIndex(root).changed, false);
});

test('description이 사라지면 인덱스가 낡은 것으로 감지된다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  writeFileSync(path.join(root, 'CLAUDE.md'), buildDocsIndex(root).content);
  // 문서에서 트리거를 지우면 --check 가 통과하면 안 된다(검사가 조용히 꺼지는 것 방지).
  writeFileSync(path.join(root, 'docs/api.md'), '# 설명 없는 문서\n');
  assert.equal(buildDocsIndex(root).changed, true);
});

test('표 셀의 파이프를 이스케이프해 표가 깨지지 않는다', () => {
  const table = renderTable(
    [{ path: 'docs/a.md', description: 'A | B 일 때', status: '', authority: '' }],
    'CLAUDE.md'
  );
  assert.match(table, /A \\\| B 일 때/);
});

test('target 기준 상대경로로 링크한다', () => {
  const table = renderTable(
    [{ path: 'docs/api/CLAUDE.md', description: '언제', status: '', authority: '' }],
    'docs/CLAUDE.md'
  );
  assert.match(table, /\(api\/CLAUDE\.md\)/);
});

test('AGENTS 모드: 루트에 AGENTS.md 만 있으면 target 없이 AGENTS.md 에 인덱스를 만든다', (context) => {
  const root = fixture({
    'AGENTS.md': `# Project\n\n${MARKERS}`,
    'docs/api/AGENTS.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = buildDocsIndex(root);
  assert.equal(result.target, 'AGENTS.md');
  assert.deepEqual(
    result.entries.map((entry) => entry.path),
    ['docs/api/AGENTS.md']
  );
  assert.match(result.content, /\[`docs\/api\/AGENTS\.md`\]\(docs\/api\/AGENTS\.md\)/);
});

test('AGENTS 모드: 루트 CLAUDE.md 가 @AGENTS.md import 면 AGENTS.md 가 target 이다', (context) => {
  const root = fixture({
    'AGENTS.md': `# Project\n\n${MARKERS}`,
    'CLAUDE.md': '@AGENTS.md\n',
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = buildDocsIndex(root);
  assert.equal(result.target, 'AGENTS.md');
  assert.equal(result.entries.some((entry) => entry.path === 'CLAUDE.md'), false);
});

test('CLAUDE 모드: 루트 CLAUDE.md 가 실제 내용이면 AGENTS.md 가 있어도 CLAUDE.md 가 target 이다', (context) => {
  const root = fixture({
    'CLAUDE.md': `# Project\n\n${MARKERS}`,
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.equal(buildDocsIndex(root).target, 'CLAUDE.md');
});

test('명시한 target 은 모드와 상관없이 그대로 쓴다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'docs/AGENTS.md': `# Docs\n\n${MARKERS}`,
    'docs/api.md': doc({ description: 'API를 호출할 때', status: 'active' }),
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = buildDocsIndex(root, { target: 'docs/AGENTS.md' });
  assert.equal(result.target, 'docs/AGENTS.md');
  assert.match(result.content, /\(api\.md\)/);
});

test('AGENTS 모드에서 마커가 없으면 AGENTS.md 이름으로 실패한다', (context) => {
  const root = fixture({ 'AGENTS.md': '# Project\n' });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.throws(() => buildDocsIndex(root), /Markers not found in AGENTS\.md/);
});
