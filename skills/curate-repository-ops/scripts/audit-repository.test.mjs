import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { auditRepository, detectInstructionMode, pointerOnlyAgent } from './audit-repository.mjs';

function fixture(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'curate-repository-ops-'));
  for (const [relativePath, contents] of Object.entries(files)) {
    const absolutePath = path.join(root, relativePath);
    mkdirSync(path.dirname(absolutePath), { recursive: true });
    writeFileSync(absolutePath, contents);
  }
  return root;
}

test('minimal AGENTS pointer contract를 판정한다', () => {
  assert.equal(
    pointerOnlyAgent('# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n'),
    true
  );
  assert.equal(
    pointerOnlyAgent('# AGENTS.md\n\nFollow `CLAUDE.md`.\n\n## Extra\n\nAnother rule.\n'),
    false
  );
});

test('계층이 갖춰진 저장소는 authority 오류가 없다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\nSee [docs](docs/CLAUDE.md).\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/CLAUDE.md': '# Docs\n\nSee [decisions](decisions/CLAUDE.md).\n',
    'docs/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/decisions/CLAUDE.md': '# Decisions\n',
    'docs/decisions/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'scripts/CLAUDE.md': '# Scripts\n\n`scripts/release.sh` is the release entrypoint.\n',
    'scripts/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'scripts/release.sh': '#!/bin/sh\nexit 0\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.summary.issues.error, 0);
  assert.equal(
    result.issues.some((issue) => issue.code === 'agents-not-pointer-only'),
    false
  );
  assert.equal(
    result.issues.some((issue) => issue.code === 'undocumented-script'),
    false
  );
});

test('authority drift, broken link, undocumented operational script를 찾는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n[missing](docs/missing.md)\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow `CLAUDE.md`.\n\n- Unique rule\n',
    'scripts/deploy.sh': '#!/bin/sh\nexit 0\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  const codes = new Set(result.issues.map((issue) => issue.code));
  assert.equal(codes.has('agents-not-pointer-only'), true);
  assert.equal(codes.has('broken-local-link'), true);
  assert.equal(codes.has('missing-domain-guide'), true);
  assert.equal(codes.has('undocumented-script'), true);
});

test('꺾쇠로 감싼 링크 대상은 로컬 파일로 오판하지 않는다', (context) => {
  // CommonMark 는 `[텍스트](<주소>)` 를 허용한다. 문서가 이 문법 자체를 설명할 때도 쓴다.
  // 예전엔 markdownLinks 가 꺾쇠를 먼저 벗겨서, localLinkTarget 의 "`<` 면 검사 안 함"
  // 판정이 영원히 안 걸리고 항상 broken-local-link 로 잡혔다(2026-08-21 실측).
  const root = fixture({
    'CLAUDE.md': '# Project\n\n맨 URL 을 `[url](<url>)` 로 감싼다.\n\n[real](docs/real.md)\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow `CLAUDE.md`.\n',
    'docs/real.md': '# real\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const broken = auditRepository(root).issues.filter((issue) => issue.code === 'broken-local-link');
  assert.deepEqual(broken, []);
});

test('fenced code 안의 함수 호출을 Markdown 링크로 오판하지 않는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n[guide](docs/guide.md)\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/guide.md': '# Guide\n\n```ts\nconst call = (t, k, ...a) => (t as any)[k](...a);\n```\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const broken = auditRepository(root).issues.filter((issue) => issue.code === 'broken-local-link');
  assert.deepEqual(broken, []);
});

test('MDX 본문의 사이트 경로(/x/)는 저장소 파일로 판정하지 않는다', (context) => {
  // Astro·Next 콘텐츠의 `[가이드](/city-guide/)` 는 사이트 주소다. 파일 시스템 절대경로로
  // 읽으면 글 하나에 링크 수만큼 오류가 난다(2026-10-28 실측: 오류 544건 전부 이것, 점수 0/100).
  const root = fixture({
    'CLAUDE.md': '# Project\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'src/content/guides/a.mdx': '# A\n\n[refund](/city-guide/) · [ja](/ja/b/)\n',
    'docs/guide.md': '# Guide\n\n[missing](./nope.md)\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const broken = auditRepository(root).issues.filter((issue) => issue.code === 'broken-local-link');
  assert.deepEqual(broken.map((issue) => issue.path), ['docs/guide.md']);
});

test('adopted root와 scoped authority의 freshness marker 누락을 찾는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n## Repository Operations Standard\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/CLAUDE.md': '# Docs\n',
    'docs/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  const codes = new Set(result.issues.map((issue) => issue.code));
  assert.equal(codes.has('missing-audit-marker'), true);
  assert.equal(codes.has('missing-review-marker'), true);
});

test('backlog가 index되지 않고 root capture rule이 없으면 찾는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\nSee [docs](docs/CLAUDE.md).\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/CLAUDE.md': '# Docs\n\n- Last reviewed: 2026-08-04\n',
    'docs/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/backlog.md': '# Backlog\n\n## Open\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const codes = new Set(auditRepository(root).issues.map((issue) => issue.code));
  assert.equal(codes.has('backlog-not-indexed'), true);
  assert.equal(codes.has('backlog-capture-rule-missing'), true);
});

test('indexed backlog와 root capture rule은 경고하지 않는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n범위 밖 항목은 [docs/backlog.md](docs/backlog.md)에 추가한다.\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/CLAUDE.md': '# Docs\n\n- Last reviewed: 2026-08-04\n\n| [backlog](./backlog.md) | 지연 항목 |\n',
    'docs/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/backlog.md': '# Backlog\n\n## Open\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const codes = new Set(auditRepository(root).issues.map((issue) => issue.code));
  assert.equal(codes.has('backlog-not-indexed'), false);
  assert.equal(codes.has('backlog-capture-rule-missing'), false);
});

test('루트 CLAUDE.md는 250줄, scoped는 400줄 예산으로 판정한다', (context) => {
  const body = (lines) => `# Doc\n\n- Last reviewed: 2026-08-04\n${'\n필요한 설명 한 줄.'.repeat(lines)}`;
  const root = fixture({
    'CLAUDE.md': body(300),
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'docs/CLAUDE.md': body(300),
    'docs/AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const oversized = auditRepository(root)
    .issues.filter((issue) => issue.code === 'oversized-claude')
    .map((issue) => issue.path);
  assert.deepEqual(oversized, ['CLAUDE.md']);
});

test('root 실행 helper와 preview template를 layout 후보로 찾는다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
    'preview.sh': '#!/bin/sh\nexit 0\n',
    'responsive-preview.html': '<!doctype html><title>Preview</title>\n',
    'index.html': '<!doctype html><title>Application</title>\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  const candidates = result.issues
    .filter((issue) => issue.code === 'root-layout-candidate')
    .map((issue) => issue.path)
    .sort();
  assert.deepEqual(candidates, ['preview.sh', 'responsive-preview.html']);
});

const IMPORT = '@AGENTS.md\n';

test('AGENTS 모드: AGENTS.md 만 있는 저장소는 포인터 없이도 오류가 없다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n\nSee [docs](docs/AGENTS.md).\n',
    'docs/AGENTS.md': '# Docs\n\n- Last reviewed: 2026-08-04\n\n`scripts/release.sh` 참고.\n',
    'scripts/AGENTS.md': '# Scripts\n\n- Last reviewed: 2026-08-04\n\n`scripts/release.sh` is the release entrypoint.\n',
    'scripts/release.sh': '#!/bin/sh\nexit 0\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.instructionMode, 'agents');
  assert.equal(result.instructionFile, 'AGENTS.md');
  assert.equal(result.summary.issues.error, 0);
  const codes = new Set(result.issues.map((issue) => issue.code));
  for (const pairRule of [
    'missing-root-claude',
    'missing-root-agents',
    'agents-without-claude',
    'claude-without-agents',
    'agents-not-pointer-only',
  ]) {
    assert.equal(codes.has(pairRule), false, pairRule);
  }
});

test('AGENTS 모드: 남은 실제 CLAUDE.md 는 오류이고 고치는 법을 알려 준다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'docs/AGENTS.md': '# Docs\n\n- Last reviewed: 2026-08-04\n',
    'docs/CLAUDE.md': '# Docs\n\n실제 규칙이 여기 남아 있다.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const shadows = auditRepository(root).issues.filter(
    (issue) => issue.code === 'claude-md-shadows-agents'
  );
  assert.deepEqual(shadows.map((issue) => [issue.severity, issue.path]), [['error', 'docs/CLAUDE.md']]);
  assert.match(shadows[0].suggestion, /docs\/AGENTS\.md/);
  assert.match(shadows[0].suggestion, /delete/);
});

test('AGENTS 모드: 루트 CLAUDE.md 가 AGENTS.md 를 말로만 가리키는 포인터면 import 가 아니라 오류다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n\n규칙.\n',
    'CLAUDE.md': '# AGENTS.md 를 따른다\n\nSee AGENTS.md.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.instructionMode, 'agents');
  assert.deepEqual(
    result.issues.filter((issue) => issue.code === 'claude-md-shadows-agents').map((issue) => issue.path),
    ['CLAUDE.md']
  );
});

test('AGENTS 모드: @AGENTS.md 한 줄 CLAUDE.md 는 허용하고 검사 대상에서 뺀다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'CLAUDE.md': IMPORT,
    'docs/AGENTS.md': '---\ndescription: 문서를 읽을 때\n---\n\n# Docs\n\n- Last reviewed: 2026-08-04\n',
    'docs/CLAUDE.md': `\n${IMPORT}\n`,
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.instructionMode, 'agents');
  assert.equal(result.summary.issues.error, 0);
  const codes = new Set(result.issues.map((issue) => issue.code));
  assert.equal(codes.has('claude-md-shadows-agents'), false);
  assert.equal(codes.has('missing-review-marker'), false);
  assert.equal(codes.has('missing-doc-trigger'), false);
});

test('AGENTS 모드: @AGENTS.md 에 줄이 더 붙으면 실제 내용이라 오류다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'CLAUDE.md': IMPORT,
    'docs/AGENTS.md': '# Docs\n',
    'docs/CLAUDE.md': `${IMPORT}\n추가 규칙.\n`,
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const shadows = auditRepository(root).issues.filter((issue) => issue.code === 'claude-md-shadows-agents');
  assert.deepEqual(shadows.map((issue) => issue.path), ['docs/CLAUDE.md']);
});

test('CLAUDE 모드: 루트 CLAUDE.md 에 @AGENTS.md 외 줄이 있으면 실제 내용이라 CLAUDE 모드다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'CLAUDE.md': `${IMPORT}\n추가 규칙.\n`,
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  assert.equal(auditRepository(root).instructionMode, 'claude');
});

test('AGENTS 모드: 짝 AGENTS.md 가 없는 @AGENTS.md import 는 오류다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'docs/CLAUDE.md': IMPORT,
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const codes = auditRepository(root).issues.map((issue) => issue.code);
  assert.equal(codes.includes('claude-import-without-agents'), true);
});

test('AGENTS 모드: 존재하지 않는 CLAUDE.md 를 가리키기만 하는 AGENTS.md 는 오류로 남긴다', (context) => {
  const root = fixture({
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.instructionMode, 'agents');
  assert.equal(result.issues.some((issue) => issue.code === 'agents-pointer-without-authority'), true);
});

test('AGENTS 모드: 예산·마커·backlog·도메인 가이드가 AGENTS.md 이름으로 돈다', (context) => {
  const body = (lines) => `# Doc\n\n- Last reviewed: 2026-08-04\n${'\n필요한 설명 한 줄.'.repeat(lines)}`;
  const root = fixture({
    'AGENTS.md': `${body(300)}\n## Repository Operations Standard\n`,
    'docs/AGENTS.md': body(300),
    'docs/backlog.md': '# Backlog\n',
    'docs/decisions/note.md': '# Decision\n',
    'scripts/run.sh': '#!/bin/sh\nexit 0\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const issues = auditRepository(root).issues;
  const byCode = (code) => issues.filter((issue) => issue.code === code).map((issue) => issue.path);
  assert.deepEqual(byCode('oversized-claude'), ['AGENTS.md']);
  assert.deepEqual(byCode('missing-audit-marker'), ['AGENTS.md']);
  assert.deepEqual(byCode('backlog-not-indexed'), ['docs/backlog.md']);
  assert.deepEqual(byCode('backlog-capture-rule-missing'), ['AGENTS.md']);
  const guides = byCode('missing-domain-guide');
  assert.equal(guides.includes('scripts/AGENTS.md'), true);
  assert.equal(guides.includes('docs/decisions/AGENTS.md'), true);
  assert.equal(guides.some((guide) => guide.endsWith('CLAUDE.md')), false);
});

test('AGENTS 모드: scoped AGENTS.md 의 Last reviewed·description 누락을 찾는다', (context) => {
  const root = fixture({
    'AGENTS.md': '# Project\n',
    'docs/AGENTS.md': '# Docs\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const missing = auditRepository(root)
    .issues.filter((issue) => ['missing-review-marker', 'missing-doc-trigger'].includes(issue.code))
    .map((issue) => issue.path);
  assert.deepEqual(missing, ['docs/AGENTS.md', 'docs/AGENTS.md']);
});

test('CLAUDE 모드: 루트 CLAUDE.md 가 실제 내용이면 AGENTS.md 가 있어도 CLAUDE 모드다', (context) => {
  const root = fixture({
    'CLAUDE.md': '# Project\n\n규칙.\n',
    'AGENTS.md': '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n',
  });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  assert.equal(result.instructionMode, 'claude');
  assert.equal(result.instructionFile, 'CLAUDE.md');
});

test('CLAUDE 모드: 루트 AGENTS.md 가 없으면 포인터 누락을 경고(error 아님)로만 알린다', (context) => {
  const root = fixture({ 'CLAUDE.md': '# Project\n' });
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const result = auditRepository(root);
  const pointer = result.issues.find((issue) => issue.code === 'missing-root-agents');
  assert.equal(pointer.severity, 'warning');
  assert.equal(result.summary.issues.error, 0);
});

test('detectInstructionMode: 파일 구성별 판정', () => {
  const read = (source) => () => source;
  assert.equal(detectInstructionMode(new Set(['AGENTS.md']), read('')).mode, 'agents');
  assert.equal(detectInstructionMode(new Set(['AGENTS.md', 'CLAUDE.md']), read(IMPORT)).mode, 'agents');
  assert.equal(detectInstructionMode(new Set(['AGENTS.md', 'CLAUDE.md']), read('# P\n\n본문\n')).mode, 'claude');
  assert.equal(detectInstructionMode(new Set(['CLAUDE.md']), read('# P\n')).mode, 'claude');
  assert.equal(detectInstructionMode(new Set(), read('')).mode, 'claude');
});
