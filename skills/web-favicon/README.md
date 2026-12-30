![web-favicon. 16 pixels. Your whole brand.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/web-favicon.jpg)

# web-favicon

**Turn your existing logo into a complete favicon set, and check that browsers really receive it.**

```bash
npx skills add woorichicken/skills@web-favicon
```

## What you get

| File | Contents |
| --- | --- |
| `icon.png` | 512×512, transparent |
| `favicon.ico` | 16, 32 and 48 px |
| `apple-icon.png` | 180×180 with a solid background, so iOS does not turn it black |

The skill starts from your approved logo and does not invent a new one. It places the files for Next.js, Vite or static HTML, then checks the page links, the downloaded files and how the icon reads at 16 px.

## Try it

- “Replace the favicon with our logo.”
- “The browser tab still shows the default icon.”

## Requirements

Python 3 and ImageMagick. For an SVG logo, a headless browser such as Playwright draws it first.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/web-favicon) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
