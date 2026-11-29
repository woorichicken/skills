# Deferred Backlog

`docs/backlog.md` is where work discovered *while doing something else* survives. Without it a
`Deferred` finding lives only in one session report and disappears.

It is not a roadmap, not a wishlist, and not a replacement for an external issue tracker. It holds
only items that were seen in this repository, with evidence, and consciously not done yet.

## Capture during unrelated work

Any session may append to `## Open` without running this skill. That is the point: the agent that
notices the problem is the one holding the evidence.

Append when all of these hold:

- the item was observed in this repository, with a concrete path or command as evidence;
- acting on it now would exceed the current request's scope;
- it has a trigger — a future event that makes it actionable.

Do not append: a general improvement idea with no observation behind it, anything already covered by
an authority document, or a task the current request actually asked for. "Would be nice" with no
owner and no trigger is not a backlog item.

A capturing session appends to `## Open` only. It does not reorder, retitle, or remove other entries.

## Entry format

```markdown
### `apps/web/src/api/orderService.ts` — 응답 캐싱 정책이 호출부마다 다름
- Discovered: 2026-08-04, ISSUE-123 주문 목록 작업 중
- Why deferred: 캐시 TTL은 API 소유자 결정이 필요하고 이번 요청 범위 밖
- Trigger: 주문 API v2 전환 착수 시
- Evidence: `orderService.ts:88`만 60s TTL, 나머지 호출부 3곳은 무캐시
- Owner: Human Review
```

`Discovered`, `Why deferred`, `Trigger`, and `Evidence` are required. `Owner` is required only when
the item needs a human decision. Write the heading as `path or area — observed problem`, never as a
solution ("캐싱 추가"), so the entry stays true if the fix changes.

## Sections and lifecycle

- `## Open` — actionable once its trigger fires.
- `## Blocked` — waiting on a human decision, an external system, or an unreleased dependency.
  Record what is being waited on.

Remove an entry in the same change that resolves it. Git history is the archive; a growing
`Resolved` section is not. If resolving it produced a durable rule or rationale, move that into the
authoritative destination (`docs/decisions/`, the scoped `CLAUDE.md`, or a runbook) — the backlog
entry itself is never the destination.

Remove an entry that is no longer reproducible against current code and say so in the report.

## Registration

- Index `backlog.md` in the `docs/CLAUDE.md` path map with status `active`.
- Root `CLAUDE.md` carries exactly one line so every session sees the capture rule without loading
  `docs/CLAUDE.md`:

  ```markdown
  작업 중 발견했지만 이번 범위가 아닌 항목은 [`docs/backlog.md`](docs/backlog.md) `## Open`에 추가한다.
  ```

Create the file only when there is a real entry. Do not create an empty backlog during bootstrap.

Do not skip the root line because the root is already long. Without it the capture rule never
reaches a session and the backlog stays empty — that one line is what makes the rest work. If the
root is at or past its length signal, add the line anyway and move some other detail down into a
scoped document. If nothing can be moved, keep the line and let the root run long: the length signal
is guidance, not a limit.

## Mode responsibilities

- `bootstrap` — record deferred findings from adoption here instead of leaving them in the report,
  then add the index entry and the root line.
- `refresh` — read the backlog at baseline. Reconcile every entry against the traced changes: an
  entry whose trigger fired is now in scope, and an entry fixed by an unrelated change is removed.
- `audit` — read it, verify entries still reproduce, and report stale ones. Never mutate.

An `## Open` list that keeps growing across reviews is itself a P2 finding: it means triage is not
happening, and the report should say so with the oldest `Discovered` date as evidence.
