# Found Defects

`docs/found-defects.md` is where a **defect you decided not to fix right now** survives.

Reading code to move, rename, or document it surfaces things that are simply wrong. Fixing them on
the spot blurs the change under review — a documentation pass turns into a behavior change nobody
reviewed. Skipping them silently means nobody looks again. Both outcomes are worse than recording
the defect and moving on.

The rule: **stopping is correct; stopping is not the end.**

## Not the same as the backlog

Keep these in separate files. Mixing them makes both unreadable, because they are read at different
moments and by different people.

| | `docs/backlog.md` | `docs/found-defects.md` |
| --- | --- | --- |
| What it holds | Improvements deliberately postponed | Things that are **wrong now** |
| Current behavior | Correct | Incorrect, or correct only by luck |
| Key field | `Trigger` — when it becomes worth doing | `Impact` — who is hurt while it stands |
| Read when | Planning the next chunk of work | Touching that area, or triaging a report |

If current behavior is defensible and you are choosing a better shape later, it is a backlog item.
If something misbehaves, misreports, or silently does nothing, it is a defect — even when nobody has
complained yet.

## When to record instead of fix

Record when any of these hold:

- fixing it changes behavior, and the current change is meant to be behavior-neutral;
- the fix needs a product or ownership decision you cannot make;
- the blast radius is larger than the current request (many call sites, a shared contract);
- you found it late and a rushed fix would ship unverified.

Fix immediately instead when it is actively destroying data, leaking credentials, or blocking the
work you were asked to do. Recording is not a way to avoid the request.

## Entry format

```markdown
### 🐛 `apps/api/src/jobs/sync.ts` — 실패를 삼켜 동기화가 조용히 멈춘다
- Date: 2026-08-07
- Where: `sync.ts:142` (catch 블록), 호출부 `scheduler.ts:30`
- What: 외부 API 4xx 를 `console.warn` 으로만 남기고 성공으로 반환한다. 대시보드는 "정상"으로
  보이지만 그날 데이터가 비어 있다.
- Surfaced by: 문서화 중 재시도 정책을 확인하다가. 운영에서 3일치 공백을 역으로 확인.
- Impact: 운영 — 사용자가 빈 리포트를 정상으로 오해한다. 감지 수단 없음.
- Workaround: 없음. 수동 재실행(`pnpm sync:manual`)으로만 복구.
- Decision: 미정 — 실패 시 알림을 어디로 보낼지(슬랙/센트리) 정해야 한다.
```

`Date`, `Where`, `What`, `Surfaced by`, `Decision` are required. Add `Impact` whenever users or
operations are affected, and `Workaround` whenever one exists — those two are what make a defect
triageable later.

Write the heading as `location — observed wrong behavior`, never as a solution, so the entry stays
true if the fix changes.

**Silent failures deserve an explicit line.** "Reports success while doing nothing" is the single
most expensive defect class to find later, because every downstream signal says the system is fine.
Say so in `What` when it applies.

## Classify so the list stays scannable

Prefix each entry so a reader can filter by who resolves it:

| Mark | Kind | Who resolves |
| --- | --- | --- |
| 🐛 | Behaves incorrectly now | Developer, once impact is agreed |
| 🧩 | The shared component/contract cannot express what the caller needs, so it worked around | Owner of the shared code |
| ❓ | Correct behavior was never decided | Product decision |

A list where everything is 🐛 usually means classification was skipped.

## Lifecycle

**Remove an entry in the same change that resolves it.** Git history is the archive; a log where
resolved and unresolved entries sit together buries the ones that still matter, and the file is read
precisely to answer "what is still wrong here?".

Before deleting, move whatever must outlive the entry into a home that actually prevents recurrence:

- a rule that must hold going forward → the scoped `CLAUDE.md` or a rule file;
- a guard that fails if the defect returns → a test;
- a decision with lasting rationale → `docs/decisions/`.

That relocation is the real protection. A resolved entry left in the log is not — nobody reads a
defect log to avoid a bug they are not already hunting, so the knowledge has to sit where the next
person will trip over it.

Remove an entry that no longer reproduces against current code as well, and say so in the report
with the reason.

If the repository's existing log already mixes resolved entries in, do not silently purge it: report
the count and let the owner decide. Adopting this rule retroactively is a separate change.

## Registration

- Index `found-defects.md` in the `docs/CLAUDE.md` path map with status `active`.
- Root `CLAUDE.md` carries one line so every session knows where defects go:

  ```markdown
  작업 중 발견했지만 지금 고치지 않는 **결함**은 [`docs/found-defects.md`](docs/found-defects.md)에 적는다.
  ```

Create the file only when there is a real entry. Adopt the repository's existing name if one already
serves this purpose — do not introduce a second defect log next to it.

## Mode responsibilities

- `bootstrap` — if defects surface during adoption, record them here rather than fixing them inside
  a structural change, then add the index entry and the root line.
- `refresh` — read the log at baseline. An entry fixed by a traced change is **removed** once its
  lasting part has a home elsewhere, and the report says what was verified; an entry whose area
  changed shape gets re-checked.
- `audit` — read it, verify entries still reproduce, and report both stale entries and defects that
  are recorded but never triaged. Never mutate.

Entries that accumulate with `Decision: 미정` and no movement across reviews are a P1 finding: the
log has become a place where problems are filed instead of decided. Report it with the oldest
undecided `Date` as evidence.
