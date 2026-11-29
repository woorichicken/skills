# Domain Contracts

## Scripts

Document every public or operational entrypoint with:

| Field | Meaning |
|---|---|
| Status | `active`, `internal`, `review-needed`, `legacy` |
| Command | Exact command and working directory |
| Purpose | User outcome, not implementation detail |
| Inputs | Arguments, files, environment variables |
| Outputs | Files, remote changes, logs, artifacts |
| Side effects | Read-only, local mutation, shared mutation, production |
| Preconditions | Services, accounts, tools, source artifacts |
| Verification | Test, dry-run, API check, visual review |
| Recovery | Rollback, cleanup, restore, or “not recoverable” |
| Replacement | Canonical successor when deprecated |

Require public CLIs to support help, non-interactive execution where applicable, input validation,
and non-zero failure codes. Prefer a safe wrapper for release, migration, backfill, and shared-data
operations.

Keep templates, fixtures, and static assets beside the script or standalone tool that owns them.
Their file type does not make them documentation.

## Migrations

Cover both database/data migrations and repository knowledge migrations.

For database/data migrations, document:

- forward-only or reversible policy;
- ordering and naming;
- transaction and locking behavior;
- idempotency/retry behavior;
- backup or restore plan;
- dry-run/sample verification;
- production approval and owner;
- application compatibility window.

For documentation/script migrations, document:

- old path and new authority;
- redirects or link updates;
- command/import consumers;
- temporary compatibility aliases;
- removal criteria and date/owner when known.

Do not call a raw SQL snippet or manual shell sequence the canonical process when a checked-in
migration tool exists.

## Design and components

`docs/design/CLAUDE.md` should map:

- design source: Figma file/node or other authority;
- design tokens and their code locations;
- shared components, variants, states, and platform owners;
- app/web/mobile correspondence;
- breakpoints and viewport fixtures;
- asset export rules;
- accessibility and interaction requirements;
- screenshot, visual regression, RMSE, or Human Review procedure;
- feedback capture and evidence retention.

Keep component API details near code when generated or frequently changing. Keep cross-component
rules, source-of-truth mapping, and verification policy in the design guide.

## Shared modules (non-UI)

A design system answers "which component do I use to show this." Nothing answers the same question
for everything that is not a screen — sending mail, uploading a file, formatting a date, exporting a
table, creating a notification, calling a third party. Without that answer each author decides
again, and the codebase grows one private copy per feature.

Record the mapping in `docs/modules/CLAUDE.md` (or a `## 공용 모듈` section of the repository guide)
in the same shape as the component table — **situation on the left, what to use on the right**:

```text
해야 하는 것                   쓰는 것
─────────────────────────────────────────────────
사용자에게 메일 보내기            lib/email  — 용도만 고르면 발신자명·템플릿은 모듈이 정한다
파일을 저장하고 링크 얻기         actions/files 의 uploadFile
날짜를 화면에 표시               lib/utils/format 의 formatDate
```

For each module also record: the single entry point, the environment variables it owns, what callers
must **not** do directly (the bypass that the module exists to prevent), and its verification.

### Choosing what becomes a module

Count first, then decide. Do not create a module because a concern *sounds* shared.

| Signal | Meaning |
|---|---|
| Same helper copied in 2+ files | Real duplication — consolidate |
| One env var read by several callers that each want a different value | **Latent bug**, not just duplication — highest priority |
| Several call sites, but each with a different destination, payload type, or lifecycle | Not duplication. A wrapper here adds a layer without removing a decision |
| One real call site, several keyword matches | Not a module. Count occurrences of the API, not of the word |

Measure with the API symbol, not the vocabulary: `rg -c "ExcelJS|writeBuffer"`, not `rg -l xlsx`.
A word-level count inflates the case for a module that has nothing to consolidate.

### The module that already exists and nobody uses

Before proposing a new module, check whether one is already there and unadopted. Compare **its
importers against the hand-rolled occurrences**:

```bash
rg -l "utils/format" | wc -l          # importers
rg -l "toLocaleDateString" | wc -l    # hand-rolled
```

When importers are far fewer, the work is adoption and discoverability, not authoring. Writing a
second module in that state makes the problem worse. Record the ratio in the audit so the gap is
visible, and route the fix to the "which module do I use" table rather than to new code.

## Decisions

Use `docs/decisions/` for durable “why”:

```text
NNNN-short-title.md
```

Each decision records status, context, decision, consequences, alternatives, and superseding
decision when applicable. Do not use ADRs for temporary task progress.

## Legacy

Do not equate “unreferenced” with “safe to delete.” Record:

- path and owner/domain;
- current status;
- why it may be legacy;
- last known consumer or purpose;
- replacement;
- unique contract/evidence it protects;
- removal blockers;
- recoverability.

Delete only after checking package commands, imports, workflows, docs, git history, local agent
tools, and external automation ownership.

## Operations

Keep deployment, OTA, environment, test-account, backfill, incident, and rollback procedures under
`docs/operations/`. Distinguish configuration presence, deployment completion, and verified
behavior. State explicitly which stage was actually checked.
