#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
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

const GOVERNED_DOMAINS = new Set([
  'decisions',
  'design',
  'legacy',
  'migrations',
  'operations',
]);

const RUNNABLE_EXTENSIONS = new Set([
  '.cjs',
  '.js',
  '.mjs',
  '.py',
  '.rb',
  '.sh',
  '.ts',
]);

const OPERATIONAL_NAME = /(backfill|capture|deploy|migrat|publish|release|seed|smoke|update)/i;
const ROOT_HTML_TOOL_NAME = /(capture|debug|gallery|preview|report|test|verify)/i;

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function walk(root, directory = root, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) {
      continue;
    }
    const absolutePath = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      continue;
    }
    if (entry.isDirectory()) {
      walk(root, absolutePath, files);
    } else if (entry.isFile()) {
      files.push(normalize(path.relative(root, absolutePath)));
    }
  }
  return files;
}

function repositoryFiles(root) {
  if (!existsSync(path.join(root, '.git'))) {
    return walk(root).sort();
  }

  try {
    return execFileSync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { cwd: root, encoding: 'utf8' }
    )
      .split('\0')
      .filter(Boolean)
      .filter((file) => existsSync(path.join(root, file)))
      .sort();
  } catch {
    return walk(root).sort();
  }
}

function readText(root, relativePath) {
  return readFileSync(path.join(root, relativePath), 'utf8');
}

function lineCount(source) {
  const lines = source.split(/\r?\n/);
  // 파일 끝 개행이 만드는 빈 조각은 줄로 세지 않는다(`wc -l`과 같은 수를 보고하기 위해).
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.length;
}

function validReviewMarker(source, label) {
  // 본문 bullet(`- Last reviewed: ...`)과 frontmatter 키(`last-reviewed: ...`)를 모두 받는다.
  // 두 표기를 함께 허용해야 frontmatter 로 옮긴 저장소와 아직 안 옮긴 저장소가 같이 통과한다.
  const flexibleLabel = label.replace(/\s+/g, '[ _-]');
  const match = source.match(
    new RegExp(`^\\s*-?\\s*${flexibleLabel}:\\s*\`?(\\d{4}-\\d{2}-\\d{2})\`?\\s*$`, 'im')
  );
  if (!match) {
    return false;
  }
  const date = new Date(`${match[1]}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === match[1];
}

// 라우팅 인덱스는 문서가 스스로 들고 있는 frontmatter 에서 생성되므로,
// 여기서는 그 값이 존재하는지만 본다. 생성은 build-docs-index.mjs 가 한다.
function frontmatterField(source, key) {
  if (!source.startsWith('---')) {
    return '';
  }
  const lines = source.split(/\r?\n/);
  if (lines[0].trim() !== '---') {
    return '';
  }
  const closing = lines.indexOf('---', 1);
  if (closing === -1) {
    return '';
  }
  for (const line of lines.slice(1, closing)) {
    const match = line.match(new RegExp(`^${key}\\s*:\\s*(.*)$`));
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  return '';
}

function isMarkdown(file) {
  return /\.(?:md|mdx)$/i.test(file);
}

function isScriptFile(file) {
  const segments = file.split('/');
  if (!segments.includes('scripts')) {
    return false;
  }
  return RUNNABLE_EXTENSIONS.has(path.extname(file));
}

function isTestOrFixture(file) {
  return (
    /(?:^|\/)(?:fixtures?|tests?)(?:\/|$)/i.test(file) ||
    /\.(?:spec|test)\.[^.]+$/i.test(file)
  );
}

function siblingPath(file, siblingName) {
  const directory = path.posix.dirname(file);
  return directory === '.' ? siblingName : `${directory}/${siblingName}`;
}

const AGENTS_FILE = 'AGENTS.md';
const CLAUDE_FILE = 'CLAUDE.md';
const AGENTS_IMPORT = '@AGENTS.md';

function pointerOnlyTo(source, targetName) {
  const meaningful = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('<!--'));
  const directives = meaningful.filter((line) => !line.startsWith('#'));
  const headings = meaningful.filter((line) => line.startsWith('#'));
  return (
    headings.length <= 1 &&
    directives.length === 1 &&
    new RegExp(targetName.replace('.', '\\.'), 'i').test(directives[0])
  );
}

function pointerOnlyAgent(source) {
  return pointerOnlyTo(source, CLAUDE_FILE);
}

// Claude Code 는 `@AGENTS.md` 한 줄짜리 CLAUDE.md 를 import 로 읽어 AGENTS.md 를 살린다.
// 한 줄이라도 더 있으면 실제 내용이라 AGENTS.md 를 끈다.
function isAgentsImport(source) {
  return source.trim() === AGENTS_IMPORT;
}

// 저장소 하나의 지시 파일 이름을 정한다. 루트에 AGENTS.md 가 있고 루트 CLAUDE.md 가 없거나
// (`@AGENTS.md` import · AGENTS.md 를 가리키기만 하는 포인터) 이면 AGENTS 모드, 그 밖은 CLAUDE 모드다.
// trace-updates.mjs · build-docs-index.mjs 에 같은 판정이 있다 — 셋을 같이 고친다.
function detectInstructionMode(fileSet, readRootFile) {
  if (!fileSet.has(AGENTS_FILE)) {
    return { mode: 'claude', fileName: CLAUDE_FILE };
  }
  if (!fileSet.has(CLAUDE_FILE)) {
    return { mode: 'agents', fileName: AGENTS_FILE };
  }
  const claudeSource = readRootFile(CLAUDE_FILE);
  if (isAgentsImport(claudeSource) || pointerOnlyTo(claudeSource, AGENTS_FILE)) {
    return { mode: 'agents', fileName: AGENTS_FILE };
  }
  return { mode: 'claude', fileName: CLAUDE_FILE };
}

function isInstructionFile(file, fileName) {
  return file === fileName || file.endsWith(`/${fileName}`);
}

function stripFencedCode(source) {
  const visibleLines = [];
  let fenceCharacter = '';
  let fenceLength = 0;

  for (const line of source.split(/\r?\n/)) {
    const opening = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (!fenceCharacter && opening) {
      fenceCharacter = opening[1][0];
      fenceLength = opening[1].length;
      continue;
    }

    if (fenceCharacter) {
      const closing = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (
        closing &&
        closing[1][0] === fenceCharacter &&
        closing[1].length >= fenceLength
      ) {
        fenceCharacter = '';
        fenceLength = 0;
      }
      continue;
    }

    visibleLines.push(line);
  }

  return visibleLines.join('\n');
}

function markdownLinks(source) {
  const links = [];
  const expression = /\[[^\]]*]\(([^)]+)\)/g;
  // 코드 예제의 `object[key](...args)` 같은 호출은 Markdown 링크가 아니다.
  // 링크 검사 전에 fenced code 를 제거해 문서 본문만 판정한다.
  for (const match of stripFencedCode(source).matchAll(expression)) {
    // 꺾쇠는 벗기지 않는다. localLinkTarget 이 `<` 를 보고 "검사 대상 아님"을 판정하는데,
    // 여기서 먼저 벗기면 그 판정이 영원히 안 걸린다. CommonMark 정식 문법인
    // `[텍스트](<주소>)` 가 항상 broken-local-link 로 잡히던 원인이다(2026-08-21).
    links.push(match[1].trim());
  }
  return links;
}

function localLinkTarget(root, sourceFile, link) {
  if (
    !link ||
    link.startsWith('#') ||
    /^[a-z][a-z0-9+.-]*:/i.test(link) ||
    link.includes('{') ||
    link.includes('<')
  ) {
    return null;
  }
  // MDX 는 사이트 콘텐츠다 — `/x/` 는 저장소 파일이 아니라 사이트 경로다.
  if (link.startsWith('/') && /\.mdx$/i.test(sourceFile)) {
    return null;
  }
  let withoutAnchor;
  try {
    withoutAnchor = decodeURIComponent(link.split('#')[0]);
  } catch {
    return null;
  }
  if (!withoutAnchor) {
    return null;
  }
  const withoutLine = withoutAnchor.replace(/:\d+$/, '');
  return path.isAbsolute(withoutLine)
    ? withoutLine
    : path.resolve(root, path.dirname(sourceFile), withoutLine);
}

function packageCommands(root, files, issues) {
  const packages = [];
  for (const file of files.filter((candidate) => candidate.endsWith('package.json'))) {
    try {
      const document = JSON.parse(readText(root, file));
      packages.push({ file, scripts: document.scripts ?? {} });
    } catch (error) {
      issues.push({
        severity: 'error',
        code: 'invalid-package-json',
        path: file,
        message: error.message,
      });
    }
  }
  return packages;
}

function hasRemoteBranch(root, branch) {
  try {
    execFileSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function hasFeedbackReleaseBlock(root, fileSet, instructionFile) {
  return ['docs/deployment.md', instructionFile].some(
    (file) => fileSet.has(file) && /<!--\s*feedback-release\b/.test(readFileSync(path.join(root, file), 'utf8'))
  );
}

function addIssue(issues, severity, code, issuePath, message, suggestion) {
  issues.push({ severity, code, path: issuePath, message, suggestion });
}

function auditRepository(root) {
  const files = repositoryFiles(root);
  const fileSet = new Set(files);
  const markdownFiles = files.filter(isMarkdown);
  const issues = [];
  const { mode, fileName } = detectInstructionMode(fileSet, (file) => readText(root, file));
  const agentsMode = mode === 'agents';

  if (!fileSet.has(fileName)) {
    addIssue(
      issues,
      'error',
      'missing-root-claude',
      fileName,
      `Root ${fileName} is missing.`,
      'Create the root authority map before adding scoped guidance. A repository that has moved to the AGENTS.md standard uses a root AGENTS.md instead.'
    );
  }
  // 피드백 반영 기준 — dev→main 승격을 쓰는 저장소는 피드백 반영 자동화가 읽는 블록을 선언해야 한다.
  // 없으면 기본값(main 배포 = 운영)으로 돌아 피드백 PR 이 main 핫픽스가 된다(2026-09-30 실측).
  if (hasRemoteBranch(root, 'dev') && !hasFeedbackReleaseBlock(root, fileSet, fileName)) {
    addIssue(
      issues,
      'warning',
      'missing-feedback-release',
      'docs/deployment.md',
      'origin/dev exists but no <!-- feedback-release --> block declares where feedback PRs go.',
      'Add the block (pr_base, resolve_when) to docs/deployment.md — format in references/documentation-architecture.md.'
    );
  }

  if (agentsMode) {
    // AGENTS 모드에서 CLAUDE.md 는 만들지 않는다. 있으면 Claude Code 는 그 폴더의 AGENTS.md 를 읽지 않는다.
    for (const file of files.filter((candidate) => isInstructionFile(candidate, CLAUDE_FILE))) {
      if (!isAgentsImport(readText(root, file))) {
        addIssue(
          issues,
          'error',
          'claude-md-shadows-agents',
          file,
          `${file} is not a bare \`${AGENTS_IMPORT}\` import, so Claude Code reads it instead of AGENTS.md and the AGENTS.md rules go silent.`,
          `Merge its content into ${siblingPath(file, AGENTS_FILE)} and delete ${file} (or reduce it to the single line \`${AGENTS_IMPORT}\`).`
        );
      } else if (!fileSet.has(siblingPath(file, AGENTS_FILE))) {
        addIssue(
          issues,
          'error',
          'claude-import-without-agents',
          file,
          `${file} imports ${AGENTS_IMPORT} but ${siblingPath(file, AGENTS_FILE)} does not exist.`,
          `Create ${siblingPath(file, AGENTS_FILE)} or delete ${file}.`
        );
      }
    }
    for (const file of files.filter((candidate) => isInstructionFile(candidate, AGENTS_FILE))) {
      if (pointerOnlyTo(readText(root, file), CLAUDE_FILE)) {
        addIssue(
          issues,
          'error',
          'agents-pointer-without-authority',
          file,
          'AGENTS.md only points to CLAUDE.md, but in AGENTS mode no CLAUDE.md carries the content.',
          'Put the real rules in AGENTS.md; do not keep a pointer to a CLAUDE.md that is gone.'
        );
      }
    }
  } else {
    if (!fileSet.has(AGENTS_FILE)) {
      addIssue(
        issues,
        'warning',
        'missing-root-agents',
        AGENTS_FILE,
        'Root AGENTS.md is missing.',
        'Add a minimal pointer to CLAUDE.md.'
      );
    }

    for (const file of files.filter((candidate) => candidate.endsWith('AGENTS.md'))) {
      const claudePath = siblingPath(file, CLAUDE_FILE);
      if (!fileSet.has(claudePath)) {
        addIssue(
          issues,
          'error',
          'agents-without-claude',
          file,
          `Sibling ${claudePath} is missing.`,
          'Create or select the scoped CLAUDE.md authority before keeping this AGENTS.md.'
        );
        continue;
      }
      if (!pointerOnlyAgent(readText(root, file))) {
        addIssue(
          issues,
          'warning',
          'agents-not-pointer-only',
          file,
          'AGENTS.md contains more than a minimal CLAUDE.md pointer.',
          'Migrate unique valid rules to CLAUDE.md, then reduce AGENTS.md.'
        );
      }
    }

    for (const file of files.filter((candidate) => candidate.endsWith('CLAUDE.md'))) {
      const agentsPath = siblingPath(file, AGENTS_FILE);
      if (!fileSet.has(agentsPath)) {
        addIssue(
          issues,
          'warning',
          'claude-without-agents',
          file,
          `Sibling ${agentsPath} is missing.`,
          'Add a minimal AGENTS.md pointer if this is an agent-governed scope.'
        );
      }
    }
  }

  for (const file of files.filter((candidate) => isInstructionFile(candidate, fileName))) {
    if (file !== fileName && !validReviewMarker(readText(root, file), 'Last reviewed')) {
      addIssue(
        issues,
        'warning',
        'missing-review-marker',
        file,
        `Scoped ${fileName} is missing a valid Last reviewed: YYYY-MM-DD marker.`,
        'Complete a scoped review, then record its review date.'
      );
    }
    if (file !== fileName && !frontmatterField(readText(root, file), 'description')) {
      addIssue(
        issues,
        'warning',
        'missing-doc-trigger',
        file,
        `Scoped ${fileName} has no frontmatter description, so it cannot be routed to from the index.`,
        'Add a frontmatter description stating when a reader needs this document, then rebuild the index with build-docs-index.mjs.'
      );
    }
  }

  if (
    fileSet.has(fileName) &&
    /Repository Operations Standard/i.test(readText(root, fileName)) &&
    !validReviewMarker(readText(root, fileName), 'Last audited')
  ) {
    addIssue(
      issues,
      'warning',
      'missing-audit-marker',
      fileName,
      'The adopted standard is missing a valid Last audited: YYYY-MM-DD marker.',
      'Complete a repository-wide audit before recording its audit date.'
    );
  }

  for (const rootDirectory of ['docs', 'scripts']) {
    if (files.some((file) => file.startsWith(`${rootDirectory}/`))) {
      const guide = `${rootDirectory}/${fileName}`;
      if (!fileSet.has(guide)) {
        addIssue(
          issues,
          'warning',
          'missing-domain-guide',
          guide,
          `${rootDirectory}/ exists without scoped ${fileName} governance.`,
          `Document the ${rootDirectory}/ map and lifecycle.`
        );
      }
    }
  }

  if (fileSet.has('docs/backlog.md')) {
    const backlogPath = path.resolve(root, 'docs/backlog.md');
    const linksTo = (source) =>
      fileSet.has(source) &&
      markdownLinks(readText(root, source)).some(
        (link) => localLinkTarget(root, source, link) === backlogPath
      );
    if (!linksTo(`docs/${fileName}`)) {
      addIssue(
        issues,
        'warning',
        'backlog-not-indexed',
        'docs/backlog.md',
        `Deferred backlog exists but docs/${fileName} does not index it.`,
        `Add backlog.md to the docs/${fileName} path map with its lifecycle.`
      );
    }
    if (!linksTo(fileName)) {
      addIssue(
        issues,
        'warning',
        'backlog-capture-rule-missing',
        fileName,
        `Root ${fileName} does not tell sessions where to record deferred work.`,
        `Add one line linking docs/backlog.md so mid-task capture happens without loading docs/${fileName}.`
      );
    }
  }

  for (const domain of GOVERNED_DOMAINS) {
    const prefix = `docs/${domain}/`;
    if (files.some((file) => file.startsWith(prefix))) {
      const guide = `${prefix}${fileName}`;
      if (!fileSet.has(guide)) {
        addIssue(
          issues,
          'warning',
          'missing-domain-guide',
          guide,
          `Detected ${domain} content without scoped guidance.`,
          `Create ${guide} only if the domain has its own lifecycle or safety rules.`
        );
      }
    }
  }

  const markdownCorpus = markdownFiles
    .map((file) => `${file}\n${readText(root, file)}`)
    .join('\n');

  for (const file of markdownFiles) {
    const source = readText(root, file);
    // 루트는 매 세션 로드되므로 예산이 더 타이트하다.
    const claudeBudget = file === fileName ? 250 : 400;
    if (isInstructionFile(file, fileName) && lineCount(source) > claudeBudget) {
      addIssue(
        issues,
        'warning',
        'oversized-claude',
        file,
        `${fileName} has ${lineCount(source)} lines (budget ${claudeBudget}).`,
        file === fileName
          ? 'Root guidance loads every session — move domain detail into scoped documentation, or record why the extra length is intentional. This budget is a signal, not a limit.'
          : 'Keep the authority map concise and move domain detail into scoped documentation.'
      );
    }
    for (const link of markdownLinks(source)) {
      const target = localLinkTarget(root, file, link);
      if (target && !existsSync(target)) {
        addIssue(
          issues,
          'error',
          'broken-local-link',
          file,
          `Broken local link: ${link}`,
          'Point to an existing authoritative file or remove the stale link.'
        );
      }
    }
  }

  const scripts = files.filter(isScriptFile);
  for (const file of scripts) {
    const documented =
      markdownCorpus.includes(file) || markdownCorpus.includes(path.posix.basename(file));
    if (!documented && !isTestOrFixture(file)) {
      addIssue(
        issues,
        OPERATIONAL_NAME.test(file) ? 'warning' : 'info',
        'undocumented-script',
        file,
        'Script is not discoverable from Markdown documentation.',
        'Document it as public/internal/review-needed, or explain why it is intentionally private.'
      );
    }
  }

  for (const file of files.filter((candidate) => !candidate.includes('/'))) {
    const extension = path.extname(file);
    const source = readText(root, file);
    const rootScript = RUNNABLE_EXTENSIONS.has(extension) && source.startsWith('#!');
    const rootHtmlTool =
      extension === '.html' && file !== 'index.html' && ROOT_HTML_TOOL_NAME.test(file);
    if (!rootScript && !rootHtmlTool) {
      continue;
    }
    addIssue(
      issues,
      'info',
      'root-layout-candidate',
      file,
      'Root utility or executable template may be misplaced.',
      'Check framework and external consumers, then move it beside its owning script/tool and update every reference.'
    );
  }

  const packages = packageCommands(root, files, issues);
  for (const packageFile of packages) {
    for (const [name, command] of Object.entries(packageFile.scripts)) {
      if (
        OPERATIONAL_NAME.test(name) &&
        !markdownCorpus.includes(name) &&
        !markdownCorpus.includes(command)
      ) {
        addIssue(
          issues,
          'warning',
          'undocumented-package-command',
          `${packageFile.file}#${name}`,
          'Operational package command is not documented.',
          'Add purpose, side effects, prerequisites, verification, and recovery.'
        );
      }
    }
  }

  const migrationFiles = files.filter((file) => /(?:^|\/)migrations?(?:\/|$)/i.test(file));
  if (
    migrationFiles.length > 0 &&
    !fileSet.has(`docs/migrations/${fileName}`) &&
    !/migration|마이그레이션/i.test(markdownCorpus)
  ) {
    addIssue(
      issues,
      'warning',
      'missing-migration-guidance',
      `docs/migrations/${fileName}`,
      `Detected ${migrationFiles.length} migration file(s) without migration guidance.`,
      'Document ordering, reversibility, idempotency, verification, and production approval.'
    );
  }

  const componentFiles = files.filter((file) => /(?:^|\/)(?:components?|tokens?)(?:\/|$)/i.test(file));
  if (
    componentFiles.length >= 5 &&
    !fileSet.has(`docs/design/${fileName}`) &&
    !/design system|design token|디자인 시스템|디자인 토큰/i.test(markdownCorpus)
  ) {
    addIssue(
      issues,
      'info',
      'missing-design-guidance',
      `docs/design/${fileName}`,
      `Detected ${componentFiles.length} component/token file(s) without an indexed design guide.`,
      'Map design sources, tokens, variants, platform parity, accessibility, and visual verification.'
    );
  }

  const legacySignals = files.filter((file) => /(?:legacy|deprecated|archive)/i.test(file));
  if (legacySignals.length > 0 && !fileSet.has(`docs/legacy/${fileName}`)) {
    addIssue(
      issues,
      'info',
      'missing-legacy-guidance',
      `docs/legacy/${fileName}`,
      `Detected ${legacySignals.length} legacy/archive path(s) without lifecycle guidance.`,
      'Record owners, replacements, removal evidence, and retention policy.'
    );
  }

  const counts = {
    error: issues.filter((issue) => issue.severity === 'error').length,
    warning: issues.filter((issue) => issue.severity === 'warning').length,
    info: issues.filter((issue) => issue.severity === 'info').length,
  };

  const score = Math.max(0, 100 - counts.error * 15 - counts.warning * 4 - counts.info);
  return {
    root,
    instructionMode: mode,
    instructionFile: fileName,
    summary: {
      files: files.length,
      markdownFiles: markdownFiles.length,
      scripts: scripts.length,
      packageCommands: packages.reduce(
        (total, packageFile) => total + Object.keys(packageFile.scripts).length,
        0
      ),
      migrations: migrationFiles.length,
      componentsAndTokens: componentFiles.length,
      score,
      issues: counts,
    },
    issues,
  };
}

function printMarkdown(result) {
  const { summary } = result;
  console.log('# Repository operations audit');
  console.log(`\nRoot: ${result.root}`);
  console.log(`Instruction file: ${result.instructionFile} (${result.instructionMode} mode)`);
  console.log(`Score: ${summary.score}/100`);
  console.log(
    `Files: ${summary.files} · Markdown: ${summary.markdownFiles} · Scripts: ${summary.scripts} · Package commands: ${summary.packageCommands}`
  );
  console.log(
    `Issues: ${summary.issues.error} error · ${summary.issues.warning} warning · ${summary.issues.info} info`
  );

  for (const severity of ['error', 'warning', 'info']) {
    const matching = result.issues.filter((issue) => issue.severity === severity);
    if (matching.length === 0) {
      continue;
    }
    console.log(`\n## ${severity.toUpperCase()}`);
    for (const issue of matching) {
      console.log(`- [${issue.code}] ${issue.path}: ${issue.message}`);
      if (issue.suggestion) {
        console.log(`  - ${issue.suggestion}`);
      }
    }
  }
}

function usage() {
  return `Usage:
  node audit-repository.mjs [repository-root]
  node audit-repository.mjs [repository-root] --json
  node audit-repository.mjs [repository-root] --check
  node audit-repository.mjs [repository-root] --strict`;
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage());
    return;
  }
  const supported = new Set(['--check', '--json', '--strict']);
  const options = argv.filter((argument) => argument.startsWith('-'));
  const unknown = options.filter((option) => !supported.has(option));
  if (unknown.length > 0) {
    throw new Error(`Unknown option: ${unknown.join(', ')}\n${usage()}`);
  }
  const positional = argv.filter((argument) => !argument.startsWith('-'));
  if (positional.length > 1) {
    throw new Error(usage());
  }
  const root = path.resolve(positional[0] ?? process.cwd());
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Repository root is not a directory: ${root}`);
  }

  const result = auditRepository(root);
  if (argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printMarkdown(result);
  }

  const shouldFail =
    result.summary.issues.error > 0 ||
    (argv.includes('--strict') && result.summary.issues.warning > 0);
  if ((argv.includes('--check') || argv.includes('--strict')) && shouldFail) {
    process.exitCode = 1;
  }
}

// 스킬이 심링크로 배치되면 process.argv[1] 은 심링크 경로, import.meta.url 은 실경로라
// 단순 비교가 절대 같아지지 않아 main() 이 조용히 실행되지 않는다. 양쪽을 realpath 로 편다.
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

export { auditRepository, detectInstructionMode, isAgentsImport, pointerOnlyAgent, pointerOnlyTo };
