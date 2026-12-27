# Initial Adoption

Use this workflow only for `bootstrap` mode.

## Inventory and authority

1. Find all `CLAUDE.md`, `AGENTS.md`, `README*`, `docs/**`, `scripts/**`, package commands,
   migrations, design/token/component sources, workflows, deployment configs, top-level utilities,
   generated artifacts, and executable templates.
2. Identify the current source of truth for each active procedure.
3. Pick the instruction file name for the repository (`agents` or `claude` mode —
   [documentation-architecture.md](documentation-architecture.md#instruction-file-name-mode)). A
   personal repository defaults to `AGENTS.md`; a company or external repository that still carries a
   real `CLAUDE.md` stays in `claude` mode unless the user asks to convert it.
4. Compare sibling `AGENTS.md` and `CLAUDE.md`. Classify every directive as duplicated, unique,
   stale, or uncertain before changing either file.
5. Design the smallest useful authority tree. Create a scoped document only for a meaningful domain
   with its own lifecycle, source of truth, or safety rules.
6. Classify misplaced files by responsibility and move scripts, templates, evidence, and temporary
   artifacts to their canonical locations. Update every consumer in the same change.

Use this baseline only where the matching domain exists (`agents` mode; in `claude` mode every
`AGENTS.md` below is `CLAUDE.md` and an optional pointer `AGENTS.md` may sit beside it):

```text
AGENTS.md
docs/
  AGENTS.md
  decisions/
  design/
  migrations/
  operations/
  legacy/
scripts/
  AGENTS.md
```

## Migrate without knowledge loss

1. Move every unique, still-valid directive into the appropriate instruction file
   (`AGENTS.md`, or `CLAUDE.md` in `claude` mode) or linked domain document.
2. Replace copied procedures with links to one authoritative document.
3. Preserve durable rationale in `docs/decisions/`.
4. Preserve historical material in `docs/legacy/` only when it protects useful evidence or context.
5. Only after proving that no unique rule will be lost, remove the second instruction file. In
   `agents` mode delete every real `CLAUDE.md` — a leftover one silently switches `AGENTS.md` off —
   or, if a tool needs the name, reduce it to the single line `@AGENTS.md`. In `claude` mode reduce
   each sibling `AGENTS.md` to:

   ```markdown
   # AGENTS.md

   Follow the instructions in `CLAUDE.md`.
   ```

## Establish freshness

- Give every active scoped authority frontmatter `description`, `authority`, `status`, `owner`,
  `last-reviewed: YYYY-MM-DD`, and explicit update triggers in the body. Write `description` as a
  reader situation, not a topic summary; it becomes the routing index's left column.
- Add the index markers to the root instruction file and generate the table:

  ```bash
  node <skill-dir>/scripts/build-docs-index.mjs <repository-root>
  ```

  Write each `description` by reading the document, not by copying its title or opening paragraph.
  An opening paragraph answers "what is this", which is the wrong question for routing.
- Record the adopted skill revision and local deviations in the root instruction file.
- Move adoption findings you deliberately deferred into `docs/backlog.md`, index it in
  `docs/AGENTS.md` (`docs/CLAUDE.md` in `claude` mode), and add the one-line capture rule to the root
  instruction file. Follow
  [deferred-backlog.md](deferred-backlog.md). Create the file only when a real entry exists.
- Set root `Last audited` only after the entire repository has been inspected and validated.
- Keep repository-specific paths, commands, owners, and deployment facts in the repository.

Run the structural audit again and validate affected commands before declaring adoption complete.
