![eli5. Big machine. Small words.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/eli5.jpg)

# eli5

**Explain a complex system to someone who has never seen it, on one page of pictures and short sentences.**

```bash
npx skills add woorichicken/skills@eli5
```

## What you get

One HTML file that opens anywhere, with no external fonts or scripts:

- three to six panels, each answering one question
- diagrams with a separate version for phone screens
- a real example, not only an analogy
- “confirmed” and “still unknown” kept apart
- a comment button on every panel. Copy the comments back to your agent and it makes the next version

A checker looks at panels, diagrams, word count and phone text size before the page is called done.

## Try it

- “Explain how this module works to someone new.”
- “Show me what caused this outage, with pictures.”
- “Why was it built this way?”

## Requirements

Node.js 20+. The phone check needs [`agent-browser`](https://github.com/vercel-labs/agent-browser). Without it, only that check fails. The skill is written in Korean.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/eli5) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
