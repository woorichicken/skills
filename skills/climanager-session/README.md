![climanager-session. Watch it work. Step in anytime.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/climanager-session.jpg)

# climanager-session

**Let your agent open terminals you can see, run other agents in them and report back.**

```bash
npx skills add woorichicken/skills@climanager-session
```

Works with [CLI Manager](https://github.com/woorichicken/CLI_manager), a macOS app. You watch the same terminal and can take over at any time.

## Try it

- “Open `~/code/api` in CLI Manager with Claude Code and fix the failing test.”
- “Start three sessions, one per package. Tell me when each finishes.”
- “Is that session done?”
- “Every weekday at 9, run the morning check in `~/code/api`.”

## Set up

1. Install [CLI Manager](https://github.com/woorichicken/CLI_manager/releases/latest) 1.10 or later. Use 1.61+ if scripts will type into agent sessions.
2. Turn on **Settings › Agents › AI Control API**. It listens on this Mac only.
3. Ask your agent to check the connection.

For a guided first run, add [`climanager-onboarding`](../climanager-onboarding).

## Good to know

- Needs Node.js 18+. No packages, MCP or account
- It works in your own terminals only when you point at one
- It refuses to close a busy session unless forced
- Sign-ins and CAPTCHAs go to you through the app inbox

## 한국어

CLI Manager 앱(macOS) 안에 눈에 보이는 터미널을 열어 에이전트를 돌리고, 끝날 때까지 기다렸다가 결과를 읽습니다. 사람은 같은 화면을 보다가 언제든 끼어들 수 있습니다. 스킬 본문은 영어입니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/climanager-session) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
