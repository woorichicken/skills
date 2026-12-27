# Repository Layout and Path Migration

Use this guide to organize physical files, not only documentation authority.

## Placement model

Keep the repository root limited to entrypoints and configuration that tools or contributors expect
there:

- the root instruction file (`AGENTS.md`; `CLAUDE.md` in `claude` mode, where `AGENTS.md` is an optional pointer), primary `README.md`, licenses, and contribution files;
- package/workspace manifests and lockfiles;
- tool-required root configuration;
- documented compatibility launchers only when an external consumer requires the old path.

Place other material by responsibility:

| Material | Preferred location |
| --- | --- |
| Cross-project operational scripts and their templates/assets | `scripts/<domain>/` |
| One application or package's implementation helper | `<app-or-package>/scripts/` |
| Standalone program with its own dependencies or UI | `tools/<tool-name>/` |
| Current policies, runbooks, maps, and durable explanations | `docs/<domain>/` |
| Durable decision rationale | `docs/decisions/` |
| Approved verification evidence | the repository's documented evidence path |
| Regenerable screenshots, logs, reports, and temporary HTML | ignored artifact/temp storage |
| Uncertain obsolete material | documented `review-needed` or `docs/legacy/` when history has value |

An HTML file consumed by a script is an executable template, not documentation. Keep it beside the
script or inside that tool's asset directory. Do not move runnable assets into `docs/` merely
because a browser can open them.

## Identify misplaced material

Inspect the whole current tree, including top-level files, before declaring the layout complete.
Look for:

- root scripts, preview pages, galleries, reports, screenshots, and generated manifests;
- scripts whose only consumer belongs to one app;
- documentation mixed with generated evidence;
- templates or fixtures separated from their owning executable;
- legacy filenames retained after every consumer moved;
- ignored local files referenced as team-canonical.

Treat audit findings as candidates. A root file may be required by a framework, package manager,
hosting provider, or external automation.

## Move safely

For each path migration:

1. Find tracked, ignored/local, generated, and external consumers. Search code, package commands,
   workflows, docs, agent rules, tests, and Git history.
2. Select the destination from responsibility and ownership, not file extension alone.
3. Move the implementation and inseparable templates/assets together.
4. Update imports, package commands, shell paths, workflows, docs, indexes, tests, ignore rules, and
   local agent guidance in the same change.
5. Add a compatibility launcher only when an external consumer cannot move atomically. Document its
   owner and removal trigger.
6. Run syntax, help/dry-run, catalog, link, and behavior checks proportional to the moved tool.
7. Verify that the old path has no remaining active consumer before removing the compatibility
   path.

Do not use a redirect or copied duplicate as the default. One canonical path plus updated consumers
prevents long-term drift.

## Apply by mode

- `bootstrap`: inventory and normalize the whole repository layout while establishing the authority
  tree.
- `refresh`: examine every changed or newly surfaced file for placement; also handle explicit
  misplaced-file feedback even when the file predates the Git baseline.
- `audit`: report placement candidates and their consumers without moving files.

Record repository-specific placement decisions in its scoped instruction file; keep this guide generic.
