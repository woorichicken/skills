import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  collectAuthorities,
  parseNameStatus,
  traceRepository,
  validDate
} from './trace-updates.mjs';

function write(root, relativePath, source) {
  const absolutePath = path.join(root, relativePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, source);
}

function git(root, args, env = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env }
  });
}

function repository() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'curate-repository-trace-'));
  git(root, ['init', '-q']);
  git(root, ['config', 'user.name', 'Repository Ops Test']);
  git(root, ['config', 'user.email', 'repository-ops@example.test']);
  return root;
}

function commit(root, message, date) {
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', message], {
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date
  });
}

test('review marker 날짜 유효성을 엄격하게 판정한다', () => {
  assert.equal(validDate('2026-07-30'), true);
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2026-7-30'), false);
});

test('root audit와 scoped review 중 가장 오래된 날짜를 기준으로 사용한다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(
    root,
    'CLAUDE.md',
    '# Root\n\n## Repository Operations Standard\n\n- Last audited: `2026-07-30`\n'
  );
  write(
    root,
    'docs/CLAUDE.md',
    '# Docs\n\n- Status: active\n- Owner: maintainers\n- Last reviewed: 2026-07-28\n'
  );
  commit(root, 'initial', '2026-07-27T12:00:00+09:00');

  const result = traceRepository(root);
  assert.equal(result.since, '2026-07-28');
  assert.equal(result.requiresFullAudit, false);
  assert.equal(result.authorities.length, 2);
});

test('누락된 freshness marker는 전체 감사를 요구한다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'CLAUDE.md', '# Root\n\n- Last audited: `2026-07-30`\n');
  write(root, 'docs/CLAUDE.md', '# Docs\n\n- Status: active\n');
  commit(root, 'initial', '2026-07-29T12:00:00+09:00');

  const authorities = collectAuthorities(root);
  const result = traceRepository(root);
  assert.equal(authorities.find((item) => item.path === 'docs/CLAUDE.md').valid, false);
  assert.equal(result.requiresFullAudit, true);
  assert.equal(result.recommendation, 'full-audit');
});

test('commit rename/delete와 staged/unstaged/untracked 변경을 저장소 전체에서 수집한다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'CLAUDE.md', '# Root\n\n- Last audited: `2026-07-30`\n');
  write(root, 'old-name.txt', 'rename me\n');
  write(root, 'delete-me.txt', 'delete me\n');
  write(root, 'modify-me.txt', 'before\n');
  commit(root, 'initial', '2026-07-29T12:00:00+09:00');

  git(root, ['mv', 'old-name.txt', 'new-name.txt']);
  git(root, ['rm', '-q', 'delete-me.txt']);
  write(root, 'committed.txt', 'committed\n');
  commit(root, 'rename and delete', '2026-07-30T10:00:00+09:00');

  write(root, 'staged.txt', 'staged\n');
  git(root, ['add', 'staged.txt']);
  write(root, 'modify-me.txt', 'after\n');
  write(root, 'untracked.txt', 'untracked\n');

  const result = traceRepository(root, { since: '2026-07-30' });
  const records = result.changes.map((change) => ({
    origin: change.origin,
    status: change.status[0],
    path: change.path,
    previousPath: change.previousPath
  }));

  assert.equal(
    records.some(
      (change) =>
        change.origin === 'commit' &&
        change.status === 'R' &&
        change.previousPath === 'old-name.txt' &&
        change.path === 'new-name.txt'
    ),
    true
  );
  assert.equal(
    records.some(
      (change) =>
        change.origin === 'commit' && change.status === 'D' && change.path === 'delete-me.txt'
    ),
    true
  );
  assert.equal(
    records.some((change) => change.origin === 'staged' && change.path === 'staged.txt'),
    true
  );
  assert.equal(
    records.some((change) => change.origin === 'unstaged' && change.path === 'modify-me.txt'),
    true
  );
  assert.equal(
    records.some((change) => change.origin === 'untracked' && change.path === 'untracked.txt'),
    true
  );
});

test('NUL name-status의 rename/copy 형식을 해석한다', () => {
  assert.deepEqual(parseNameStatus('M\0file.txt\0', 'staged'), [
    {
      status: 'M',
      path: 'file.txt',
      previousPath: null,
      origin: 'staged',
      commit: null
    }
  ]);
  assert.deepEqual(parseNameStatus('R100\0before.txt\0after.txt\0', 'commit', 'abc'), [
    {
      status: 'R100',
      path: 'after.txt',
      previousPath: 'before.txt',
      origin: 'commit',
      commit: 'abc'
    }
  ]);
});

test('AGENTS 모드: AGENTS.md 의 audit·review marker 중 가장 오래된 날짜를 기준으로 쓴다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(
    root,
    'AGENTS.md',
    '# Root\n\n## Repository Operations Standard\n\n- Last audited: `2026-07-30`\n'
  );
  write(root, 'CLAUDE.md', '@AGENTS.md\n');
  write(root, 'docs/AGENTS.md', '# Docs\n\n- Last reviewed: 2026-07-28\n');
  commit(root, 'initial', '2026-07-27T12:00:00+09:00');

  const authorities = collectAuthorities(root);
  assert.deepEqual(
    authorities.map((item) => [item.path, item.marker]),
    [
      ['AGENTS.md', 'Last audited'],
      ['docs/AGENTS.md', 'Last reviewed']
    ]
  );
  const result = traceRepository(root);
  assert.equal(result.since, '2026-07-28');
  assert.equal(result.requiresFullAudit, false);
});

test('AGENTS 모드: marker 가 빠진 scoped AGENTS.md 는 전체 감사를 요구한다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'AGENTS.md', '# Root\n\n- Last audited: `2026-07-30`\n');
  write(root, 'docs/AGENTS.md', '# Docs\n');
  commit(root, 'initial', '2026-07-29T12:00:00+09:00');

  const result = traceRepository(root);
  assert.equal(result.recommendation, 'full-audit');
  assert.deepEqual(
    result.invalidAuthorities.map((item) => item.path),
    ['docs/AGENTS.md']
  );
});

test('AGENTS 모드: 의미 라우팅 힌트가 scoped AGENTS.md 로 간다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'AGENTS.md', '# Root\n\n- Last audited: `2026-07-30`\n');
  write(root, 'docs/migrations/AGENTS.md', '# Migrations\n\n- Last reviewed: 2026-07-30\n');
  write(root, 'scripts/AGENTS.md', '# Scripts\n\n- Last reviewed: 2026-07-30\n');
  commit(root, 'initial', '2026-07-30T12:00:00+09:00');
  write(root, 'db/migrations/001.sql', 'select 1;\n');

  const hints = traceRepository(root, { since: '2026-07-31' }).routingHints;
  const migrations = hints.find((hint) => hint.authority === 'docs/migrations/AGENTS.md');
  assert.deepEqual(migrations.paths, ['db/migrations/001.sql']);
  assert.equal(hints.some((hint) => hint.authority.endsWith('CLAUDE.md')), false);
});

test('CLAUDE 모드: 루트 CLAUDE.md 가 실제 내용이면 AGENTS.md 포인터가 있어도 CLAUDE.md 를 authority 로 쓴다', (context) => {
  const root = repository();
  context.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'CLAUDE.md', '# Root\n\n- Last audited: `2026-07-30`\n');
  write(root, 'AGENTS.md', '# AGENTS.md\n\nFollow the instructions in `CLAUDE.md`.\n');
  write(root, 'docs/migrations/CLAUDE.md', '# Migrations\n\n- Last reviewed: 2026-07-30\n');
  commit(root, 'initial', '2026-07-30T12:00:00+09:00');
  write(root, 'db/migrations/001.sql', 'select 1;\n');

  const result = traceRepository(root, { since: '2026-07-30' });
  assert.deepEqual(
    result.authorities.map((item) => item.path),
    ['CLAUDE.md', 'docs/migrations/CLAUDE.md']
  );
  assert.equal(
    result.routingHints.some((hint) => hint.authority === 'docs/migrations/CLAUDE.md'),
    true
  );
});
