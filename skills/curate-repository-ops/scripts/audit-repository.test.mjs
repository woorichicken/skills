import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { auditRepository, pointerOnlyAgent } from './audit-repository.mjs';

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
