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

## 한국어

웹 앱에 PostHog를 붙이고, 개발 서버 트래픽이 운영 지표에 섞이지 않게 막고, 이벤트가 실제로 들어오는지 확인합니다. 「PostHog 붙여줘」 「이벤트가 안 보인다」라고 하면 됩니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/posthog-analytics) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
