# Adoption and Versioning

## Source and revision

Keep this skill in a dedicated Git repository and expose it to agent runtimes with symlinks. Do not
maintain copied runtime versions. A Git tag or commit is the standard revision.

Record adoption in the target repository's root instruction file (`AGENTS.md`; `CLAUDE.md` in a
repository still in `claude` mode — see [documentation-architecture.md](documentation-architecture.md#instruction-file-name-mode)):

```markdown
## Repository Operations Standard

- Standard: `curate-repository-ops@<git-tag-or-commit>`
- Last audited: `YYYY-MM-DD`
- Local deviations:
  - None.
```

This declaration is descriptive, not a second configuration system. `AGENTS.md` remains the only
project-owned authority. Update the revision only after running the audit and the repository's
relevant checks.

Use root `Last audited` for a completed repository-wide audit. Use scoped `Last reviewed` markers
for incremental refresh. Do not advance either marker merely because a file was touched.

## Local adaptation

Choose the smallest useful profile:

| Profile                | Typical scopes                                                                 |
| ---------------------- | ------------------------------------------------------------------------------ |
| Small library          | root, `docs/`, `scripts/`                                                      |
| Product repository     | decisions, design, migrations, operations, legacy as present                   |
| High-risk data/service | product scopes plus explicit approval, rollback, retention, and audit evidence |

Local deviations are valid when they explain a repository constraint. Record:

- the common rule being changed;
- the local replacement;
- why the difference exists;
- owner or review trigger;
- whether the deviation is temporary.

Do not fork the skill merely to encode one repository's paths or commands.

## Upgrade process

1. Identify the previously adopted tag or commit from root `AGENTS.md`.
2. Review skill changes since that revision.
3. Run the deterministic audit with the new revision.
4. Classify new findings as common-standard drift, valid local deviation, or false positive.
5. Apply objective changes and validate affected commands.
6. Update the adopted revision. Update root `Last audited` only if the upgrade included a complete
   repository audit; otherwise advance only the scoped authorities actually reviewed.
7. Preserve unresolved decisions under Human Review.

For a breaking standard change, use a new major Git tag and include a migration note in the skill
repository's release history. Keep the target repository's normal Git history as the record of its
adoption changes.
