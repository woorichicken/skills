![climanager-onboarding. First steps, one at a time.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/climanager-onboarding.jpg)

# climanager-onboarding

**Connect your agent to CLI Manager for the first time, one step at a time.**

```bash
npx skills add woorichicken/skills@climanager-onboarding
```

Your agent walks through the setup with you and tries each step:

1. check that the AI Control API is on
2. choose a project folder
3. open and close one test session, with no model cost
4. if you want them, set up templates, the Chat view and the phone connection

It asks before choosing a folder. You turn the settings on yourself.

## Try it

- “Set up CLI Manager.”
- “Connect my phone.”

## Requirements

[CLI Manager](https://github.com/woorichicken/CLI_manager) (macOS) and [`climanager-session`](../climanager-session), which does the actual work:

```bash
npx skills add woorichicken/skills@climanager-session
```

## 한국어

CLI Manager를 처음 연결할 때 에이전트가 한 단계씩 함께 확인합니다. API 켜기, 폴더 고르기, 시험 세션 열고 닫기까지가 기본이고 템플릿·채팅 화면·휴대폰 연결은 원할 때만 합니다. `climanager-session`이 필요합니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/climanager-onboarding) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
