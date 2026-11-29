# Documentation Architecture

## Core model

Manage documentation and scripts as one versioned knowledge tree:

```text
root CLAUDE.md
  ├─ docs/CLAUDE.md
  │   ├─ backlog.md
  │   ├─ decisions/CLAUDE.md
  │   ├─ design/CLAUDE.md
  │   ├─ migrations/CLAUDE.md
  │   ├─ operations/CLAUDE.md
  │   └─ legacy/CLAUDE.md
  └─ scripts/CLAUDE.md
```

Every scoped `AGENTS.md` points only to its sibling `CLAUDE.md`. This creates one editable
authority while remaining discoverable to Codex-style agents.

The tree above is the **ownership** hierarchy: it decides who may edit what. It is not the
**routing** path. A reader looking for a document must not have to walk it level by level — see
[Routing index](#routing-index).

## Routing index

Ownership nests; routing must stay flat. Walking `root → docs → docs/<domain>` to answer one
question loads two intermediate files whose only useful content is a pointer, and the middle level
usually mixes authoring rules into the path a reader is merely passing through.

Keep exactly one flat index, in root `CLAUDE.md`, listing every routable document at any depth:

```markdown
### Which document to read when

<!-- docs-index:start -->
| When | Document |
| --- | --- |
| Calling the API, or a shared seeded account is involved | [`docs/api/CLAUDE.md`](docs/api/CLAUDE.md) |
| Before deploying, or before pushing to a branch that auto-deploys | [`docs/operations/CLAUDE.md`](docs/operations/CLAUDE.md) |
<!-- docs-index:end -->
```

Rules:

- The left column is a **reader situation**, never a description of the document. "Design source
  map and component mapping" is a topic; "when matching an app screen against its web counterpart"
  is a trigger. Only the second lets a reader decide without opening the file.
- Generate the table with `build-docs-index.mjs`; never hand-maintain it. A hand-kept table drifts
  from the tree the moment a document is added by someone who did not know the table existed.
- Replace only between the markers. Everything outside them is human-authored.
- Intermediate `CLAUDE.md` files then keep authoring and lifecycle rules only, which readers load
  when writing docs rather than when finding them.

## Document frontmatter

Each routable document owns its own trigger, so the index can be generated rather than maintained:

```yaml
---
description: When a reader needs this document, stated as a situation
authority: What this document is the source of truth for
status: active | review-needed | superseded | archived
owner: team or role
last-reviewed: YYYY-MM-DD
---
```

- `description` is required for a document to appear in the index. Its absence is a warning in the
  structural audit, not silent omission.
- `status: archived` and `superseded` are excluded from routing; they remain readable history.
- Do not also keep `Status`/`Owner`/`Last reviewed` as body bullets. Two copies of the same field
  drift. The audit accepts either spelling so a repository can migrate incrementally.

## Where knowledge belongs

Not every durable fact belongs in the repository. Decide before writing, because a fact placed in
the wrong layer is either duplicated across repositories or lost to the one that owns it.

| Layer | Holds | Test |
|---|---|---|
| Repository `docs/` | Facts true only in this repository: API contracts, deployment ownership, decisions, known traps | Would this be wrong or meaningless in another repository? |
| Skill | Procedures repeated across repositories | Have I written this same procedure in a second repository? |
| Personal/team knowledge base | Domain knowledge independent of any repository | Would this still matter if every repository were deleted? |

When a repository document starts explaining a general procedure, move the procedure to a skill and
leave the repository-specific parameters behind. Volume problems in `docs/` are almost always a
misplaced layer, not too much documentation.

Keep dated evidence — capture output, test reports, verification manifests — out of the routing
index entirely. Evidence records what was true at one moment; authority states what is true now.

## Responsibilities

### Root `CLAUDE.md`

Keep it short enough to load every session. Include:

- project purpose and package/application map;
- global invariants and safety rules;
- source-of-truth map;
- development, verification, and release entrypoints;
- the generated routing index, so one hop reaches any document;
- cross-domain rules such as app/web parity or shared-account serialization.

Move long runbooks, inventories, historical narratives, and one-feature details into scoped docs.

The audit reports root guidance past 250 lines. Treat that as a signal to check what belongs
elsewhere, **not as a limit**: exceed it deliberately when the content genuinely has to load every
session, and record why. The finding is a warning, never an error, and a repository may legitimately
carry a long root.

### Root `AGENTS.md`

Use only:

```markdown
# AGENTS.md

Follow the instructions in `CLAUDE.md`.
```

Before reducing an existing file, migrate every unique valid instruction out of it.

### `docs/CLAUDE.md`

Define authoring and lifecycle rules only:

- naming, linking, and frontmatter conventions;
- lifecycle states: `active`, `review-needed`, `superseded`, `archived`;
- when a new scoped `CLAUDE.md` is justified;
- freshness and review expectations;
- evidence retention and what must not be committed;
- `backlog.md` when it exists, as the single home for deferred work
  ([deferred-backlog.md](deferred-backlog.md)).

Do not copy the root project overview, and do not keep a directory map here. Readers looking for a
document use the generated root index; this file is for readers who are *writing* one.

### Scoped `docs/*/CLAUDE.md`

Describe only that directory:

- what belongs here and what does not;
- path/index of current documents;
- required metadata or templates;
- update triggers;
- validation and archival rules;
- related scripts and authoritative source files.

### `scripts/CLAUDE.md`

Define:

- public entrypoints versus internal helpers;
- naming and placement rules;
- side-effect and production safety conventions;
- documentation pairing;
- test/dry-run/help requirements;
- legacy classification and removal evidence.

## When to create scoped guidance

Create a scoped `CLAUDE.md` when at least one applies:

- the directory has a distinct maintenance lifecycle;
- commands can mutate data or production;
- contributors repeatedly rediscover the same procedure;
- the domain has its own source-of-truth rules;
- the directory contains enough material that the parent index becomes noisy.

Do not create one for a small passive folder with no special rules.

## Linking rules

- Parent guidance links to child guidance; child guidance links back only when useful.
- Link to one authoritative procedure rather than copying commands.
- Use relative links inside the repository.
- Keep historical links out of active runbooks unless clearly labeled.
- If code or config is the truth, name the exact source path.

## Migration sequence

1. Inventory all instructions and links.
2. Mark duplicated, unique, stale, and uncertain content.
3. Select the authoritative destination for each valid item.
4. Move content in small reviewable changes.
5. Replace duplicates with links.
6. Reduce `AGENTS.md` to the pointer contract.
7. Validate links and commands.
8. Archive only after the active tree is complete.

## 피드백 반영 기준 블록 (`docs/deployment.md`)

`dev → main` 승격을 쓰는 저장소는 `docs/deployment.md` 에 아래 블록을 둔다. 피드백 반영·승격 자동화가
이 값으로 PR 대상 브랜치와 제보 resolved 시점을 정한다. 없으면 기본값 `main · deployed`.

```markdown
<!-- feedback-release
pr_base: dev            # 피드백 수정 PR 대상
resolve_when: promoted  # deployed | promoted
-->
```

`origin/dev` 가 있는데 블록이 없으면 `audit-repository.mjs` 가 `missing-feedback-release` 경고를 낸다.

