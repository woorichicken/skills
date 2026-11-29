# Initial Adoption

Use this workflow only for `bootstrap` mode.

## Inventory and authority

1. Find all `CLAUDE.md`, `AGENTS.md`, `README*`, `docs/**`, `scripts/**`, package commands,
   migrations, design/token/component sources, workflows, deployment configs, top-level utilities,
   generated artifacts, and executable templates.
2. Identify the current source of truth for each active procedure.
3. Compare sibling `AGENTS.md` and `CLAUDE.md`. Classify every directive as duplicated, unique,
   stale, or uncertain before changing either file.
4. Design the smallest useful authority tree. Create a scoped pair only for a meaningful domain
   with its own lifecycle, source of truth, or safety rules.
5. Classify misplaced files by responsibility and move scripts, templates, evidence, and temporary
   artifacts to their canonical locations. Update every consumer in the same change.

Use this baseline only where the matching domain exists:

```text
CLAUDE.md
AGENTS.md
docs/
  CLAUDE.md
  AGENTS.md
  decisions/
  design/
  migrations/
  operations/
  legacy/
scripts/
  CLAUDE.md
  AGENTS.md
```

## Migrate without knowledge loss

1. Move every unique, still-valid directive into the appropriate `CLAUDE.md` or linked domain
   document.
2. Replace copied procedures with links to one authoritative document.
3. Preserve durable rationale in `docs/decisions/`.
4. Preserve historical material in `docs/legacy/` only when it protects useful evidence or context.
5. Only after proving that no unique rule will be lost, reduce each sibling `AGENTS.md` to:

   ```markdown
   # AGENTS.md

   Follow the instructions in `CLAUDE.md`.
   ```

## Establish freshness

- Give every active scoped authority frontmatter `description`, `authority`, `status`, `owner`,
  `last-reviewed: YYYY-MM-DD`, and explicit update triggers in the body. Write `description` as a
  reader situation, not a topic summary; it becomes the routing index's left column.
- Add the index markers to root `CLAUDE.md` and generate the table:

  ```bash
  node <skill-dir>/scripts/build-docs-index.mjs <repository-root>
  ```

  Write each `description` by reading the document, not by copying its title or opening paragraph.
  An opening paragraph answers "what is this", which is the wrong question for routing.
- Record the adopted skill revision and local deviations in root `CLAUDE.md`.
- Move adoption findings you deliberately deferred into `docs/backlog.md`, index it in
  `docs/CLAUDE.md`, and add the one-line capture rule to root `CLAUDE.md`. Follow
  [deferred-backlog.md](deferred-backlog.md). Create the file only when a real entry exists.
- Set root `Last audited` only after the entire repository has been inspected and validated.
- Keep repository-specific paths, commands, owners, and deployment facts in the repository.

Run the structural audit again and validate affected commands before declaring adoption complete.
