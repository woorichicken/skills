![posthog-analytics. Count the real ones.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/posthog-analytics.jpg)

# posthog-analytics

**Add PostHog to a web app, keep development traffic out, and confirm events really arrive.**

```bash
npx skills add woorichicken/skills@posthog-analytics
```

Wiring takes minutes. The skill covers what goes wrong afterwards:

- local and preview traffic mixed into production numbers
- signed-in people counted as strangers because `identify` is missing
- a working setup judged broken, because PostHog drops headless browsers and new events take time to appear
- the wrong account, when the CLI and another tool are signed in differently

It also helps you choose between PostHog and Google Analytics first.

## Try it

- “Add PostHog to this app.”
- “Events are not showing up.”
- “Should we use GA or PostHog?”

## Requirements

A PostHog account and the official [`@posthog/cli`](https://www.npmjs.com/package/@posthog/cli). Examples use Next.js 15.3+. The skill changes your app code and PostHog project. It is written in Korean.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/posthog-analytics) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
