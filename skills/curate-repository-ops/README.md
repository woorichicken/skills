![curate-repository-ops. Docs that keep up with the code.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/curate-repository-ops.jpg)

# curate-repository-ops

**Keep a repository’s agent instructions, docs and scripts in step with the code.**

```bash
npx skills add woorichicken/skills@curate-repository-ops
```

## Three modes

| Mode | When | Changes files? |
| --- | --- | --- |
| `bootstrap` | The repository has no documentation standard yet | Yes |
| `refresh` | The standard exists and the docs may have fallen behind | Only what is affected |
| `audit` | You want a report first | No |

## What the scripts do

- `audit-repository.mjs` finds broken links, missing guides and misplaced files
- `trace-updates.mjs` lists what changed since the last review and which document owns it
- `build-docs-index.mjs` builds one flat index, so an agent finds the right document in one step

It works with `AGENTS.md` or `CLAUDE.md` as the main instruction file, and warns when one silently hides the other.

## Try it

- “Set up AGENTS.md and docs for this repository.”
- “Bring the docs up to date with the code.”
- “Audit the repository layout. Do not change anything.”

## Requirements

Git and Node.js 20+.

## 한국어

저장소의 `AGENTS.md`·`CLAUDE.md`·`docs/`·스크립트 배치를 처음 세우거나, 코드와 어긋난 곳을 찾아 맞춥니다. 「AGENTS.md 갱신해줘」 「코드와 문서 차이 봐줘」라고 하면 됩니다. `audit`은 읽기만 합니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/curate-repository-ops) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
