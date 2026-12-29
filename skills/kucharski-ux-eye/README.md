![kucharski-ux-eye. Measure it. Then fix it.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/kucharski-ux-eye.jpg)

# kucharski-ux-eye

**Measure why an AI-generated dashboard looks terrible, then prove the fix with numbers and captures.**

```bash
npx skills add woorichicken/skills@kucharski-ux-eye
```

Turns Adam Kucharski's [*Ten reasons your vibe-coded dashboard looks terrible*](https://kucharski.substack.com/p/ten-reasons-your-vibe-coded-dashboard) into a procedure you can run. This is an independent adaptation. He did not make or endorse it.

| before | after |
| --- | --- |
| ![Before: a 12-column table fills the first screen](https://raw.githubusercontent.com/woorichicken/kucharski-ux-eye/HEAD/assets/before-analytics-1440.png) | ![After: three accounts that need attention come first](https://raw.githubusercontent.com/woorichicken/kucharski-ux-eye/HEAD/assets/after-analytics-1440.png) |

Before, the largest text on this screen was its own name. After, it is the number of accounts that need attention. The captures use test data.

## What it measures

| Kind | Asks | How |
| --- | --- | --- |
| Judgment | What should the viewer look at first? | One question card per screen, answered by a person |
| Hierarchy | Does everything carry the same weight? | Audit of the rendered page |
| Consistency | Are sizes, colors and spacing all over the place? | Code scan and page audit |

## Try it

- “Check the UX of this screen.”
- “This dashboard looks amateurish. Where do I start?”
- “The font sizes are all over the place.”

## Requirements

Node.js 18+. The page audit uses the Playwright already installed in your project. The skill and its script output are in Korean.

## 한국어

AI가 만든 대시보드가 왜 어색한지 10가지 렌즈로 재고 고칩니다. 「UX 봐줘」 「화면이 어설퍼 보여」라고 하면 됩니다. 취향이나 브랜드 색은 판단하지 않습니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/kucharski-ux-eye) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
