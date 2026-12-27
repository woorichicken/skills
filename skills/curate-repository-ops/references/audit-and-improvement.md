# Audit and Improvement

## Finding classes

### P0 — safety and false authority

- production or shared-data mutation presented as harmless;
- stale credentials or secret handling;
- wrong release/migration command;
- removing or reducing an instruction file (`CLAUDE.md` → `AGENTS.md` merge, pointer reduction) would discard unique instructions;
- a real `CLAUDE.md` left in an `AGENTS.md`-mode repository, which silently switches the `AGENTS.md` rules off (`claude-md-shadows-agents`);
- a document claims verification that did not occur;
- two active documents prescribe conflicting canonical procedures.

### P1 — reproducibility and drift

- command, path, version, runtime, or package-manager mismatch;
- operational script missing prerequisites, side effects, or recovery;
- broken local links;
- ignored/local-only tool referenced as team-canonical;
- missing migration or design source-of-truth guide;
- external deployment ownership not recorded;
- **one environment variable read by several call sites that each need a different value** — the
  fallbacks in code look intentional but never apply once the variable is set, so every caller
  silently gets one caller's value (found in practice: four mail senders sharing `RESEND_FROM`, so
  receipts went out under the newsletter sender name).

### P2 — structure and maintainability

- oversized root guidance;
- duplicated prose that should be linked;
- inconsistent naming or status vocabulary;
- internal helper exposed as public entrypoint;
- **shared module exists but is unadopted** — compare its importers against hand-rolled occurrences
  of the same concern; a large gap means the fix is discoverability (the "which module do I use"
  table), not another module;
- **no mapping for non-UI concerns** — mail, upload, formatting, export, notification have no
  recorded canonical module, so each feature author picks again;
- operational helper, executable template, or generated report left at the repository root without
  a tool-required reason;
- old evidence and generated artifacts without retention policy;
- missing CI for deterministic read-only checks;
- **`docs/backlog.md` entries that only accumulate** — nothing removed across several reviews, or
  entries that no longer reproduce against current code. Cite the oldest `Discovered` date.

## Change policy

### Auto-fix

Apply when the result is objective and reversible:

- broken relative link with one evident target;
- command alias that directly reflects an existing package command;
- version/path wording contradicted by checked-in config;
- missing pointer `AGENTS.md` in a `claude`-mode repository, after unique rules are safely migrated;
- formatting or index drift.

### Human Review

Stop or isolate when deciding:

- which external deployment target is authoritative;
- whether a script or document can be deleted;
- production rollout or data migration;
- design/product intent;
- ownership, retention, or rollback policy with no evidence.

### Deferred

Record the reason, risk, and next evidence needed. “Would be nice” without an owner or trigger is not
an actionable backlog item.

A deferred finding that exists only in the run report is lost. In `bootstrap` and `refresh`, write it
into `docs/backlog.md` using [deferred-backlog.md](deferred-backlog.md). In `audit`, report it and
name the entry that should be created, but do not write the file.

## Scorecard

Avoid pretending that a numeric score proves correctness. Use scores only as navigation:

- Authority: one clear source of truth per domain;
- Reproducibility: commands and prerequisites can be followed from a fresh clone;
- Safety: side effects, approval, serialization, and recovery are explicit;
- Discoverability: public scripts and domain docs have indexed entrypoints;
- Freshness: statements match checked-in sources;
- Legacy hygiene: uncertain material has status and removal evidence.

Support every low score with concrete paths and findings.

## Final report

Report:

```text
Outcome
Authority tree
Changes
Validation
P0 / P1 / P2
Human Review
Unverified assumptions
```

Do not claim completion for production behavior, visual fidelity, or migrations that were not
actually exercised.
