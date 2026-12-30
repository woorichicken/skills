![beastbane. New model. New beast. Unleash it.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/beastbane.jpg)

# Beastbane

**Revisit existing code with a fresh model. Reproduce what was missed, and prove the fix keeps what already worked.**

```bash
npx skills add woorichicken/skills@beastbane
```

## Two patches. Which one ships?

Two search boxes are open. You type in the first, then the second. Both patches stop an old response from overwriting a newer one. Only one lets both boxes finish their own searches.

![Replay of two simultaneous searches. The shared counter loses the left result. Separate counters keep both.](https://raw.githubusercontent.com/woorichicken/beastbane/HEAD/assets/two-searches.gif)

| Scenario | Original | Patch A | Patch B |
| --- | --- | --- | --- |
| One ordinary search | Pass | Pass | Pass |
| A slow older result arrives last | Fail | Pass | Pass |
| Two search boxes work independently | Pass | Pass | Fail |
| **Verdict** | Baseline | **Accept** | **Reject** |

This is a synthetic example. [Run it yourself](https://github.com/woorichicken/beastbane#two-patches-which-one-ships) offline with Git and Node.js. The demo lives in the archived repository.

## Try it

- “Use Beastbane to inspect search for stale results. Show a minimal reproduction. Do not edit.”
- “Use Beastbane to repair one confirmed bug. Preserve error handling and existing tests.”
- “Use Beastbane for an hour. Limit worker calls to 12. Do not edit.”

## What gets checked

| Question | Evidence |
| --- | --- |
| Did it actually fail? | Reproduce on the original revision, then replay the same inputs on the patch |
| Is it faster? | Compare equivalent results, count operations or use repeated paired measurements |
| Is the workflow easier? | Count actions for the same goal and keep consent, recovery and undo intact |

## Requirements

Git and Node.js 20+. Start from a clean, isolated checkout. [Timed reviews](references/timed.md) call a model repeatedly and can cost money, so set a call limit. A time limit alone does not cap cost.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/beastbane) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
