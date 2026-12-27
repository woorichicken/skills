---
name: curate-repository-ops
description: "저장소의 운영 지침과 문서·스크립트를 정리한다. 「AGENTS.md 갱신해줘」「루트 파일 정리해줘」「코드와 문서 차이 봐줘」."
---

# Curate Repository Ops

Treat documentation and scripts as one versioned knowledge tree. Keep `AGENTS.md` as the
authoritative contract at each governed directory (scoped ones live at `docs/*/AGENTS.md`) and do
not create `CLAUDE.md` — if a tool needs one, it is the single line `@AGENTS.md`. A repository that
has not moved yet keeps the earlier `CLAUDE.md` standard (see below). Adapt the standard to the
repository instead of creating empty folders mechanically.

## Instruction file name (mode)

Decide this first; the scripts apply the same rule and print it (`Instruction file: … mode`).

| Mode     | Select when                                                                                                                           | Authority                | `CLAUDE.md`                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------ |
| `agents` | Root `AGENTS.md` exists and root `CLAUDE.md` is absent, exactly `@AGENTS.md`, or only points to `AGENTS.md`                            | `AGENTS.md` everywhere   | Never create; stray one is an error  |
| `claude` | Anything else — root `CLAUDE.md` with real content (company and external repositories), or neither file                                | `CLAUDE.md` everywhere   | Authority; a sibling `AGENTS.md` is an optional pointer (missing one is only a warning) |

Why: Claude Code ignores `AGENTS.md` whenever a `CLAUDE.md` exists in the working directory or an
ancestor, except a `CLAUDE.md` that is exactly `@AGENTS.md`. A real `CLAUDE.md` left in an `agents`
repository silently turns its `AGENTS.md` rules off (audit error `claude-md-shadows-agents`).
This skill never converts a `claude`-mode repository on its own; convert only when the user asks. A
new personal repository starts in `agents` mode. Everywhere below, `AGENTS.md` means "the repository's
instruction file" — read it as `CLAUDE.md` in `claude` mode. Details:
[documentation-architecture.md](references/documentation-architecture.md#instruction-file-name-mode).

## Select one mode

Explicit user intent wins. Otherwise select deterministically:

| Mode        | Select when                                                                                                                    | Mutation                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `bootstrap` | The repository has no adopted standard, its authority tree is missing, or the user requests initial organization/migration     | Allowed within the request                         |
| `refresh`   | The repository already records the standard and review markers, and the user requests an update or latest-state reconciliation | Update only affected authority and supporting docs |
| `audit`     | The user asks to inspect, score, review, or propose improvements without requesting changes                                    | Read-only                                          |

If the repository is partly adopted or any required freshness marker is missing, use `bootstrap`
or a full `audit`; do not invent a Git baseline. Do not run all three modes in sequence.

## Common preflight

1. Read repository and personal instructions.
2. Inspect Git status and preserve unrelated changes.
3. `git fetch` and count how far the working tree trails the default branch
   (`git rev-list --count HEAD..origin/main`). If it trails at all, read the authority files from the
   default branch (`git ls-tree --name-only origin/main`, `git show origin/main:<path>`) before
   creating or restructuring any of them. A stale worktree makes existing documents look missing and
   hides which file the repository treats as authoritative. Incident (2026-09-20): a worktree five
   commits behind showed no root `CLAUDE.md`, so one was created as the authority with `AGENTS.md`
   shrunk to a pointer — while the default branch already had the reverse convention (`AGENTS.md`
   authoritative, `CLAUDE.md` a pointer) plus content the stale copy lacked. Pushing it would have
   deleted that content; it was caught only by reading `origin/main` just before the push.
   **Measure again right before dispatching reconciliation agents and before editing the root.** A
   refresh runs long, and other sessions keep merging. Incident (2026-10-11): the worktree was even
   at preflight but fell 27 commits behind mid-run (three PRs touched root `CLAUDE.md`, the backlog
   and a doc an agent was editing), so agents were reconciling docs against code that no longer
   matched `main`. If it trails, tell running agents to verify against `git show origin/main:<path>`
   and keep their hunks minimal, then commit their work and `git merge origin/main` before writing
   your own root edits on top of the merged version.
4. Identify current sources of truth before moving, deduplicating, or declaring anything legacy.
5. Read `docs/backlog.md` if it exists. Its entries are standing deferred work carried in from
   earlier sessions, so treat them as input to this run. Follow
   [deferred-backlog.md](references/deferred-backlog.md).
6. Read the repository's defect log if it exists (`docs/found-defects.md` or the local equivalent).
   Entries there are known-wrong behavior, not postponed improvements — reconcile them the same way.
   Follow [found-defects.md](references/found-defects.md).
7. Run the structural audit as evidence:

   ```bash
   node <skill-dir>/scripts/audit-repository.mjs <repository-root>
   ```

Use `--check` to fail on structural errors and `--strict` to fail on warnings too. Treat audit and
trace output as evidence, never as an automatic deletion list.

8. Check whether the generated routing index is current (read-only):

   ```bash
   node <skill-dir>/scripts/build-docs-index.mjs <repository-root> --check
   ```

Routing must stay one hop deep: the root instruction file (`AGENTS.md`) carries a generated flat index of every routable
document, and each document owns its own trigger in frontmatter. Nesting the index mirrors the
ownership tree and makes readers load pointer files to reach an answer. See
[documentation-architecture.md](references/documentation-architecture.md).
Read [repository-layout.md](references/repository-layout.md) whenever the task includes physical
file organization, root cleanup, or path migration.

## Mode workflow

### Bootstrap

Read and follow [initial-adoption.md](references/initial-adoption.md). Also read:

- [documentation-architecture.md](references/documentation-architecture.md) for the authority tree;
- [repository-layout.md](references/repository-layout.md) for physical file placement and moves;
- [domain-contracts.md](references/domain-contracts.md) for scripts, migrations, design, **shared
  non-UI modules** (which module to use for mail, upload, formatting, export), operations,
  decisions, and legacy;
- [adoption-and-versioning.md](references/adoption-and-versioning.md) before recording a revision.

### Refresh

Read and follow [incremental-refresh.md](references/incremental-refresh.md).

Before tracing Git, ask exactly one question unless the user already answered it:

> 마지막 문서 검토 이후 Git에서 확인할 수 없는 특이사항이 있었나요? 예: 실제
> migration/backfill 실행, 수동 배포, 외부 설정 변경, 일회성 스크립트 실행, 파일 수동 삭제,
> 운영·디자인 정책 변경. 없으면 “없음”이라고 답해주세요.

Then run:

```bash
node <skill-dir>/scripts/trace-updates.mjs <repository-root>
node <skill-dir>/scripts/trace-updates.mjs <repository-root> --json
```

Collect committed, staged, unstaged, untracked, renamed, copied, and deleted changes across the
whole repository. Use routing hints only after collection; never limit discovery to predetermined
documentation or script paths. Reconcile the placement of added, renamed, or newly discovered
files, and update every consumer when a path changes.

### Audit

Keep the repository unchanged. Inspect the whole current tree and Git status, run the structural
audit, and read [audit-and-improvement.md](references/audit-and-improvement.md). Read the relevant
domain references only where findings require them. Include misplaced root utilities, generated
artifacts, and executable templates in the report. Report concrete paths and evidence.

## Common completion

1. Verify current code and configuration; Git history is discovery evidence, not current truth.
2. Run link, catalog, test, type, fixture, and dry-run checks proportional to the changes.
3. Re-run `audit-repository.mjs`. In `bootstrap` and `refresh`, also rebuild the routing index with
   `build-docs-index.mjs` and confirm `--check` passes; in `audit`, only run `--check`, never write.
4. Separate findings into:
   - `Auto-fix`: objective, reversible drift;
   - `Human Review`: ownership, product, deletion, or production decisions;
   - `Deferred`: valid improvement with explicit reason. In `bootstrap` and `refresh`, write these
     into `docs/backlog.md` instead of leaving them in the report;
     [deferred-backlog.md](references/deferred-backlog.md) defines the entry contract.
   - `Defect`: behavior that is **wrong now** but that you are deliberately not fixing in this run —
     fixing it would smuggle a behavior change into a structural one, or the decision is not yours.
     Record it in the defect log, never in the improvement backlog;
     [found-defects.md](references/found-defects.md) defines the entry contract and the split.
     Reading code to reorganize it is exactly when these surface, so expect them.
5. Update a scoped `Last reviewed` only after examining that authority against all routed changes.
   Update root `Last audited` only after a repository-wide audit.
6. Report what was verified, what was not verified, and why. Use
   [audit-and-improvement.md](references/audit-and-improvement.md) for P0/P1/P2 findings.

Do not deploy, publish, mutate shared data, or delete uncertain legacy material merely because an
audit found it.

## Output contract

Return:

1. target knowledge-tree summary;
2. files created, moved, updated, retained, and proposed for review;
3. drift and safety issues fixed;
4. validation results;
5. P0/P1/P2 improvement backlog;
6. defects recorded but not fixed, with their impact — never leave these implicit in prose;
7. explicit Human Review decisions still needed;
8. selected mode, baseline or full-audit reason, adopted revision, and local deviations.

Put the full contract in the report file; the terminal reply is a few lines plus one table. In
**Human Review**, split items into *needs a decision now* and *recorded only*, and write each one as
its effect on the person ("if the DB is ever restored from backup, an already-published post could go
out again — no effect today"), not as code paths. If nothing needs a decision now, say so. Incident
(2026-10-11): four "decisions" written in code terms were sent back first as too long, then as
not understandable at all — none of them needed a decision. If the session ran other work earlier
(a feedback cycle, say), open with which job this report covers.

Keep project-specific facts in the target repository. Keep this skill generic and reusable.
