#!/usr/bin/env node

// 문서가 스스로 들고 있는 frontmatter description 을 모아 라우팅 인덱스를 만든다.
// 사람이 표를 손으로 유지하면 문서 추가와 표 갱신이 따로 놀아 drift 가 생기므로,
// "언제 읽는지"는 문서 안에 두고 인덱스는 매번 생성한다.
//
// audit-repository.mjs 와 분리한 이유: audit 은 저장소를 바꾸지 않는 검사기이고
// (스킬의 `audit` 모드는 read-only 계약이다) 이 스크립트는 파일을 쓴다.

import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.next',
  '.turbo',
  '.vercel',
  '.wrangler',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'vendor',
]);

const START_MARKER = '<!-- docs-index:start -->';
const END_MARKER = '<!-- docs-index:end -->';

// archived 는 실행 지침이 아니라 역사적 근거라 라우팅 대상이 아니다.
const EXCLUDED_STATUSES = new Set(['archived', 'superseded']);

const AGENTS_FILE = 'AGENTS.md';
const CLAUDE_FILE = 'CLAUDE.md';
const AGENTS_IMPORT = '@AGENTS.md';

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function walk(root, directory = root, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) {
        walk(root, path.join(directory, entry.name), files);
      }
    } else if (entry.isFile()) {
      files.push(normalize(path.relative(root, path.join(directory, entry.name))));
    }
  }
  return files;
}

function repositoryFiles(root) {
  if (!existsSync(path.join(root, '.git'))) {
    return walk(root).sort();
  }
  try {
    return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\0')
      .filter(Boolean)
      .filter((file) => existsSync(path.join(root, file)))
      .sort();
  } catch {
    return walk(root).sort();
  }
}

// 의존성 없이 쓰는 최소 파서다. 중첩 구조는 지원하지 않는다 —
// 값은 한 줄 스칼라 또는 YAML 블록 스칼라(`>` · `|`)다.
function parseFrontmatter(source) {
  if (!source.startsWith('---')) {
    return null;
  }
  const lines = source.split(/\r?\n/);
  if (lines[0].trim() !== '---') {
    return null;
  }
  const closing = lines.indexOf('---', 1);
  if (closing === -1) {
    return null;
  }
  const fields = {};
  const body = lines.slice(1, closing);
  for (let i = 0; i < body.length; i += 1) {
    const match = body[i].match(/^([A-Za-z][\w-]*)\s*:\s*(.*)$/);
    if (!match) {
      continue;
    }
    let value = match[2].trim();
    // YAML 블록 스칼라(`>` · `|`)는 다음 들여쓴 줄들이 값이다. 스킬 설명은 대부분 이 형태라
    // 한 줄로만 읽으면 인덱스 칸에 기호 한 글자(`>`)만 남는다(2026-09-14 실측).
    if (/^[>|][+-]?$/.test(value)) {
      const parts = [];
      while (i + 1 < body.length && (/^\s+\S/.test(body[i + 1]) || body[i + 1].trim() === '')) {
        i += 1;
        if (body[i].trim()) {
          parts.push(body[i].trim());
        }
      }
      value = parts.join(' ');
    }
    fields[match[1]] = value.replace(/^["']|["']$/g, '');
  }
  return fields;
}

// Claude Code 는 `@AGENTS.md` 한 줄짜리 CLAUDE.md 를 import 로 읽는다. 한 줄이라도 더 있으면 실제 내용이다.
function isAgentsImport(source) {
  return source.trim() === AGENTS_IMPORT;
}

function pointsOnlyToAgents(source) {
  const meaningful = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('<!--'));
  const directives = meaningful.filter((line) => !line.startsWith('#'));
  const headings = meaningful.filter((line) => line.startsWith('#'));
  return headings.length <= 1 && directives.length === 1 && /AGENTS\.md/i.test(directives[0]);
}

// 루트에 AGENTS.md 가 있고 루트 CLAUDE.md 가 없거나(`@AGENTS.md` import · AGENTS.md 를 가리키기만 하는 포인터)
// 이면 AGENTS 모드, 그 밖은 CLAUDE 모드다. audit-repository.mjs · trace-updates.mjs 에 같은 판정이 있다 — 셋을 같이 고친다.
function defaultTarget(root) {
  const hasAgents = existsSync(path.join(root, AGENTS_FILE));
  const hasClaude = existsSync(path.join(root, CLAUDE_FILE));
  if (!hasAgents) {
    return CLAUDE_FILE;
  }
  if (!hasClaude) {
    return AGENTS_FILE;
  }
  const claudeSource = readFileSync(path.join(root, CLAUDE_FILE), 'utf8');
  return isAgentsImport(claudeSource) || pointsOnlyToAgents(claudeSource) ? AGENTS_FILE : CLAUDE_FILE;
}

function collectEntries(root, targetFile) {
  const entries = [];
  for (const file of repositoryFiles(root)) {
    if (!/\.(?:md|mdx)$/i.test(file) || file === targetFile) {
      continue;
    }
    const fields = parseFrontmatter(readFileSync(path.join(root, file), 'utf8'));
    if (!fields || !fields.description) {
      continue;
    }
    // MDX 사이트 글도 검색용 description 을 든다. 라우팅 문서는 authority 를 같이 들어서 그걸로 가른다.
    if (/\.mdx$/i.test(file) && !fields.authority) {
      continue;
    }
    if (EXCLUDED_STATUSES.has((fields.status ?? '').toLowerCase())) {
      continue;
    }
    entries.push({
      path: file,
      description: fields.description,
      status: fields.status ?? '',
      authority: fields.authority ?? '',
    });
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

function escapeCell(value) {
  return value.replace(/\|/g, '\\|');
}

function renderTable(entries, targetFile) {
  if (entries.length === 0) {
    return '_frontmatter `description`을 가진 문서가 없습니다._';
  }
  const base = path.posix.dirname(targetFile);
  const lines = ['| 언제 읽나 | 문서 |', '| --- | --- |'];
  for (const entry of entries) {
    const link = base === '.' ? entry.path : path.posix.relative(base, entry.path);
    const note = entry.status === 'review-needed' ? ' _(review-needed)_' : '';
    lines.push(`| ${escapeCell(entry.description)}${note} | [\`${link}\`](${link}) |`);
  }
  return lines.join('\n');
}

function buildDocsIndex(root, options = {}) {
  const target = options.target ?? defaultTarget(root);
  const targetPath = path.join(root, target);
  if (!existsSync(targetPath)) {
    throw new Error(`Index target not found: ${target}`);
  }
  const source = readFileSync(targetPath, 'utf8');
  const start = source.indexOf(START_MARKER);
  const end = source.indexOf(END_MARKER);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `Markers not found in ${target}. 인덱스를 넣을 자리에 아래 두 줄을 먼저 추가한다:\n${START_MARKER}\n${END_MARKER}`
    );
  }

  const entries = collectEntries(root, normalize(target));
  const table = renderTable(entries, normalize(target));
  const next =
    `${source.slice(0, start + START_MARKER.length)}\n${table}\n${source.slice(end)}`;

  return { target, entries, changed: next !== source, content: next, targetPath };
}

function usage() {
  return `Usage:
  node build-docs-index.mjs [repository-root]
  node build-docs-index.mjs [repository-root] --check
  node build-docs-index.mjs [repository-root] --json
  node build-docs-index.mjs [repository-root] --target docs/AGENTS.md

  기본 target 은 저장소의 루트 지시 파일이다 — 루트 AGENTS.md 가 있고 루트 CLAUDE.md 가 없거나
  \`@AGENTS.md\` import 면 AGENTS.md, 그 밖은 CLAUDE.md.
  --check  파일을 쓰지 않고, 인덱스가 낡았으면 exit 1`;
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage());
    return;
  }
  const supported = new Set(['--check', '--json', '--target']);
  const options = argv.filter((argument) => argument.startsWith('-'));
  const unknown = options.filter((option) => !supported.has(option));
  if (unknown.length > 0) {
    throw new Error(`Unknown option: ${unknown.join(', ')}\n${usage()}`);
  }

  const targetIndex = argv.indexOf('--target');
  const target = targetIndex === -1 ? undefined : argv[targetIndex + 1];
  if (targetIndex !== -1 && (!target || target.startsWith('-'))) {
    throw new Error(`--target needs a path\n${usage()}`);
  }

  const positional = argv.filter(
    (argument, index) => !argument.startsWith('-') && !(targetIndex !== -1 && index === targetIndex + 1)
  );
  if (positional.length > 1) {
    throw new Error(usage());
  }
  const root = path.resolve(positional[0] ?? process.cwd());
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Repository root is not a directory: ${root}`);
  }

  const result = buildDocsIndex(root, { target });

  if (argv.includes('--json')) {
    console.log(
      JSON.stringify(
        { target: result.target, changed: result.changed, entries: result.entries },
        null,
        2
      )
    );
  } else {
    console.log(`${result.target}: ${result.entries.length} documents indexed`);
    for (const entry of result.entries) {
      console.log(`- ${entry.path}`);
    }
  }

  if (argv.includes('--check')) {
    if (result.changed) {
      console.error(`\n${result.target} 인덱스가 문서 frontmatter와 다릅니다. 재생성하세요.`);
      process.exitCode = 1;
    }
    return;
  }

  if (result.changed) {
    writeFileSync(result.targetPath, result.content);
    console.log(`\nUpdated ${result.target}`);
  } else {
    console.log('\nAlready up to date');
  }
}

// 스킬이 심링크로 배치되면 process.argv[1] 은 심링크 경로, import.meta.url 은 실경로라
// 단순 비교가 절대 같아지지 않는다. 양쪽 다 realpath 로 펴서 비교한다.
function invokedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (invokedDirectly()) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

export { buildDocsIndex, defaultTarget, parseFrontmatter, renderTable };
