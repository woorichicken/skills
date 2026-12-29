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

## 한국어

복잡한 코드·시스템·장애 원인을 처음 보는 사람도 알 수 있게 그림과 짧은 글로 된 HTML 한 장으로 만듭니다. 「쉽게 설명해줘」 「그림으로 보여줘」라고 하면 됩니다. 패널마다 의견을 적어 돌려주면 다음 판을 고칩니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/eli5) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
