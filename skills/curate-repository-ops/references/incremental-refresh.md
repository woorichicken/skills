# Incremental Refresh

Use this workflow only for `refresh` mode.

## Establish the baseline

1. Capture the user's answer about events Git cannot reveal. Keep it as review evidence; do not
   write “none” into project docs unless that fact is useful beyond this refresh.
2. Read root `Last audited` and every active scoped `Last reviewed`.
3. Read `docs/backlog.md`. Carry its `## Open` and `## Blocked` entries into this run as known
   deferred work; they are not discovered by Git tracing.
4. Use the oldest valid date as an inclusive discovery boundary starting at local `00:00`.
5. If a required marker is absent, invalid, or unreliable after rebases/history replacement, stop
   treating the run as incremental and perform a full audit.

Inclusive date overlap is intentional. Rechecking a same-day change is safer than missing one.
Dates are human-readable freshness markers, not exact Git cursors.

## Trace without path filtering

Run `trace-updates.mjs`. Its input scope is the whole repository:

- commits on the current `HEAD` ancestry since the boundary;
- staged and unstaged worktree changes;
- untracked files;
- additions, modifications, deletions, renames, and copies.

Do not preselect `docs/`, `scripts/`, migrations, or design paths. Categorization and authority
routing happen only after complete collection. Review both old and new paths for renames.

If the trace is extremely large, process it in batches without narrowing the collected scope.
Preserve totals and unresolved paths between batches.

Check the placement of every added, renamed, or explicitly reported file. Physical organization
feedback is in scope even when the misplaced file predates the baseline. When moving it, update all
tracked and known local consumers before advancing freshness markers.

## Reconcile against current truth

For every routed or semantically related authority:

1. Inspect the changed implementation, configuration, command, and current consumers.
2. Compare the current authority and supporting docs.
3. Update only statements affected by verified changes.
4. Classify obsolete-looking material using current references, Git history, and external ownership;
   never delete it solely because the current tree does not reference it.
5. Include the user's non-Git events in the same reconciliation.

Git explains what may have changed. Current code, configuration, deployed ownership evidence, and
human-provided external facts determine what is true now.

## Reconcile the backlog

For every `docs/backlog.md` entry, decide one of:

- its trigger fired, so it is in scope for this run or is reported as newly actionable;
- an unrelated change already fixed it, so remove the entry and say which change fixed it;
- it no longer reproduces against current code, so remove it and record that in the report;
- it still holds, so leave it untouched.

Add entries for work this run deliberately deferred. Follow
[deferred-backlog.md](deferred-backlog.md) for the entry contract and registration.

## Advance freshness markers

- Advance `last-reviewed` only for an authority actually reconciled against all routed changes.
- Leave unaffected or partially reviewed authorities unchanged.
- Rebuild the routing index whenever a document was added, moved, retired, or had its
  `description` changed, then confirm it is current:

  ```bash
  node <skill-dir>/scripts/build-docs-index.mjs <repository-root>
  node <skill-dir>/scripts/build-docs-index.mjs <repository-root> --check
  ```
- Advance root `Last audited` only if the run expanded into and completed a repository-wide audit.
- Record the new adopted skill revision only after the new standard and relevant checks pass.

Report the inclusive baseline, total traced changes, affected authorities, unchanged authorities,
non-Git events, unresolved routing, and any reason the run became a full audit.
