#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SEMANTIC_ROUTES = [
  {
    authority: 'docs/migrations/CLAUDE.md',
    pattern: /(^|\/)(migrations?|schema|database|backfills?)(\/|[._-]|$)/i
  },
  {
    authority: 'docs/operations/CLAUDE.md',
    pattern:
      /(^|\/)(deploy|deployment|release|ota|eas|vercel|wrangler|workflows?|environments?|incidents?)(\/|[._-]|$)/i
  },
  {
    authority: 'docs/design/CLAUDE.md',
    pattern: /(^|\/)(design|figma|tokens?|components?|screenshots?|captures?|visual)(\/|[._-]|$)/i
  },
  {
    authority: 'docs/decisions/CLAUDE.md',
    pattern: /(^|\/)(decisions?|adrs?)(\/|[._-]|$)/i
  },
  {
    authority: 'docs/legacy/CLAUDE.md',
    pattern: /(^|\/)(legacy|deprecated|archive|archived)(\/|[._-]|$)/i
  },
  {
    authority: 'scripts/CLAUDE.md',
    pattern: /(^|\/)scripts?(\/|$)/i
  }
];

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function runGit(root, args, options = {}) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    });
  } catch (error) {
    if (options.allowFailure) {
      return '';
    }
    const detail = error.stderr?.toString().trim() || error.message;
    throw new Error(`git ${args.join(' ')} failed: ${detail}`);
  }
}

function repositoryFiles(root) {
  return runGit(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
    .split('\0')
    .filter(Boolean)
    .map(normalize)
    .filter((file) => existsSync(path.join(root, file)))
    .sort();
}

function validDate(value) {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function markerValue(source, label) {
  // 본문 bullet(`- Last reviewed: ...`)과 frontmatter 키(`last-reviewed: ...`)를 모두 받는다.
  // audit-repository.mjs 는 이미 두 표기를 허용하는데 여기만 bullet 전용이라,
  // frontmatter 로 옮긴 저장소는 마커가 있어도 매번 full-audit 판정을 받았다.
  const flexibleLabel = label.replace(/\s+/g, '[ _-]');
  const match = source.match(
    new RegExp(`^\\s*-?\\s*${flexibleLabel}:\\s*\`?(\\d{4}-\\d{2}-\\d{2})\`?\\s*$`, 'im')
  );
  return match?.[1] ?? null;
}

function collectAuthorities(root, files = repositoryFiles(root)) {
  return files
    .filter((file) => file === 'CLAUDE.md' || file.endsWith('/CLAUDE.md'))
    .map((file) => {
      const source = readFileSync(path.join(root, file), 'utf8');
      const marker = file === 'CLAUDE.md' ? 'Last audited' : 'Last reviewed';
      const date = markerValue(source, marker);
      return {
        path: file,
        marker,
        date,
        valid: date !== null && validDate(date)
      };
    });
}

function parseNameStatus(source, origin, commit = null) {
  const tokens = source.split('\0');
  const changes = [];

  for (let index = 0; index < tokens.length; ) {
    let statusToken = tokens[index++];
    if (!statusToken) {
      continue;
    }

    let firstPath = null;
    const tabIndex = statusToken.indexOf('\t');
    if (tabIndex >= 0) {
      firstPath = statusToken.slice(tabIndex + 1);
      statusToken = statusToken.slice(0, tabIndex);
    } else {
      firstPath = tokens[index++] || null;
    }

    if (!firstPath) {
      continue;
    }

    const kind = statusToken[0];
    if (kind === 'R' || kind === 'C') {
      const secondPath = tokens[index++] || null;
      if (!secondPath) {
        continue;
      }
      changes.push({
        status: statusToken,
        path: normalize(secondPath),
        previousPath: normalize(firstPath),
        origin,
        commit
      });
      continue;
    }

    changes.push({
      status: statusToken,
      path: normalize(firstPath),
      previousPath: null,
      origin,
      commit
    });
  }

  return changes;
}

function committedChanges(root, since) {
  if (!since) {
    return { commits: [], changes: [] };
  }

  const boundary = `${since}T00:00:00`;
  const commits = runGit(root, ['rev-list', `--since=${boundary}`, 'HEAD'], {
    allowFailure: true
  })
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  const changes = commits.flatMap((commit) =>
    parseNameStatus(
      runGit(root, [
        'diff-tree',
        '--root',
        '--no-commit-id',
        '--name-status',
        '-z',
        '-r',
        '-M',
        '-C',
        commit
      ]),
      'commit',
      commit
    )
  );
  return { commits, changes };
}

function worktreeChanges(root) {
  const staged = parseNameStatus(
    runGit(root, ['diff', '--cached', '--name-status', '-z', '-M', '-C']),
    'staged'
  );
  const unstaged = parseNameStatus(
    runGit(root, ['diff', '--name-status', '-z', '-M', '-C']),
    'unstaged'
  );
  const untracked = runGit(root, ['ls-files', '--others', '--exclude-standard', '-z'])
    .split('\0')
    .filter(Boolean)
    .map((file) => ({
      status: '??',
      path: normalize(file),
      previousPath: null,
      origin: 'untracked',
      commit: null
    }));
  return [...staged, ...unstaged, ...untracked];
}

function nearestAuthority(file, authorities) {
  const candidates = authorities
    .map((authority) => {
      const directory = path.posix.dirname(authority.path);
      const matches = directory === '.' || file === directory || file.startsWith(`${directory}/`);
      return matches ? { path: authority.path, depth: directory.split('/').length } : null;
    })
    .filter(Boolean)
    .sort((left, right) => right.depth - left.depth);
  return candidates[0]?.path ?? null;
}

function routingHints(changes, authorities) {
  const authoritySet = new Set(authorities.map((authority) => authority.path));
  const routes = new Map();

  for (const change of changes) {
    const inspectedPaths = [change.path, change.previousPath].filter(Boolean);
    const candidates = new Set();
    for (const changedPath of inspectedPaths) {
      const nearest = nearestAuthority(changedPath, authorities);
      if (nearest) {
        candidates.add(nearest);
      }
      for (const route of SEMANTIC_ROUTES) {
        if (authoritySet.has(route.authority) && route.pattern.test(changedPath)) {
          candidates.add(route.authority);
        }
      }
    }
    for (const authority of candidates) {
      if (!routes.has(authority)) {
        routes.set(authority, new Set());
      }
      routes.get(authority).add(change.path);
      if (change.previousPath) {
        routes.get(authority).add(change.previousPath);
      }
    }
  }

  return [...routes.entries()]
    .map(([authority, paths]) => ({ authority, paths: [...paths].sort() }))
    .sort((left, right) => left.authority.localeCompare(right.authority));
}

function uniqueChangedPaths(changes) {
  return [
    ...new Set(changes.flatMap((change) => [change.previousPath, change.path]).filter(Boolean))
  ].sort();
}

function traceRepository(root, options = {}) {
  const repositoryRoot = path.resolve(root);
  runGit(repositoryRoot, ['rev-parse', '--is-inside-work-tree']);

  const authorities = collectAuthorities(repositoryRoot);
  const invalidAuthorities = authorities.filter((authority) => !authority.valid);
  const dates = authorities
    .filter((authority) => authority.valid)
    .map((authority) => authority.date);
  const oldestMarker = dates.length > 0 ? dates.sort()[0] : null;
  const since = options.since ?? oldestMarker;
  if (options.since && !validDate(options.since)) {
    throw new Error(`--since must use YYYY-MM-DD: ${options.since}`);
  }

  const committed = committedChanges(repositoryRoot, since);
  const worktree = worktreeChanges(repositoryRoot);
  const changes = [...committed.changes, ...worktree];
  const requiresFullAudit =
    !options.since && (authorities.length === 0 || invalidAuthorities.length > 0 || !oldestMarker);

  return {
    repositoryRoot,
    recommendation: requiresFullAudit ? 'full-audit' : 'refresh',
    since,
    boundary: since ? `${since}T00:00:00 (repository local time, inclusive)` : null,
    baselineSource: options.since ? 'override' : 'oldest-authority-marker',
    requiresFullAudit,
    invalidAuthorities,
    authorities,
    commits: committed.commits,
    changes,
    changedPaths: uniqueChangedPaths(changes),
    routingHints: routingHints(changes, authorities),
    summary: {
      authorities: authorities.length,
      invalidAuthorities: invalidAuthorities.length,
      commits: committed.commits.length,
      changes: changes.length,
      changedPaths: uniqueChangedPaths(changes).length,
      staged: worktree.filter((change) => change.origin === 'staged').length,
      unstaged: worktree.filter((change) => change.origin === 'unstaged').length,
      untracked: worktree.filter((change) => change.origin === 'untracked').length
    }
  };
}

function printMarkdown(result) {
  console.log('# Repository update trace');
  console.log('');
  console.log(`- Recommendation: ${result.recommendation}`);
  console.log(`- Baseline: ${result.boundary ?? 'unavailable'}`);
  console.log(`- Baseline source: ${result.baselineSource}`);
  console.log(`- Commits: ${result.summary.commits}`);
  console.log(`- Change records: ${result.summary.changes}`);
  console.log(`- Unique changed paths: ${result.summary.changedPaths}`);
  console.log(
    `- Worktree: staged ${result.summary.staged}, unstaged ${result.summary.unstaged}, untracked ${result.summary.untracked}`
  );

  if (result.invalidAuthorities.length > 0) {
    console.log('');
    console.log('## Full-audit reasons');
    for (const authority of result.invalidAuthorities) {
      console.log(`- ${authority.path}: missing or invalid ${authority.marker}`);
    }
  }

  console.log('');
  console.log('## Authority freshness');
  for (const authority of result.authorities) {
    console.log(
      `- ${authority.path}: ${authority.marker} ${authority.date ?? 'missing'}${
        authority.valid ? '' : ' (invalid)'
      }`
    );
  }

  console.log('');
  console.log('## Changed paths');
  if (result.changes.length === 0) {
    console.log('- None');
  }
  for (const change of result.changes) {
    const rename = change.previousPath ? `${change.previousPath} -> ` : '';
    const commit = change.commit ? ` ${change.commit.slice(0, 8)}` : '';
    console.log(`- [${change.origin}${commit}] ${change.status} ${rename}${change.path}`);
  }

  console.log('');
  console.log('## Routing hints');
  console.log('These hints do not limit discovery and require semantic review.');
  if (result.routingHints.length === 0) {
    console.log('- None');
  }
  for (const route of result.routingHints) {
    console.log(`- ${route.authority}: ${route.paths.length} path(s)`);
  }
}

function usage() {
  return `Usage:
  node trace-updates.mjs [repository-root]
  node trace-updates.mjs [repository-root] --json
  node trace-updates.mjs [repository-root] --since YYYY-MM-DD`;
}

function parseArguments(argv) {
  const options = { json: false, since: null, root: null };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--json') {
      options.json = true;
    } else if (argument === '--since') {
      options.since = argv[index + 1] ?? null;
      index += 1;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (argument.startsWith('--')) {
      throw new Error(`Unsupported option: ${argument}`);
    } else if (options.root === null) {
      options.root = argument;
    } else {
      throw new Error(`Unexpected argument: ${argument}`);
    }
  }
  if (argv.includes('--since') && options.since === null) {
    throw new Error('--since requires YYYY-MM-DD');
  }
  return options;
}

function main(argv) {
  const options = parseArguments(argv);
  if (options.help) {
    console.log(usage());
    return;
  }

  const result = traceRepository(options.root ?? process.cwd(), {
    since: options.since
  });
  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printMarkdown(result);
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
    console.error(usage());
    process.exitCode = 1;
  }
}

export {
  collectAuthorities,
  parseArguments,
  parseNameStatus,
  routingHints,
  traceRepository,
  validDate
};
