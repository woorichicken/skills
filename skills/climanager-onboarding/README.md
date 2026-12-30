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

It asks before choosing a folder. Anything that has to be switched on, you switch on yourself.

## Try it

- “Set up CLI Manager.”
- “Connect my phone.”

## Requirements

[CLI Manager](https://github.com/woorichicken/CLI_manager) (macOS) and [`climanager-session`](../climanager-session), which does the actual work:

```bash
npx skills add woorichicken/skills@climanager-session
```

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/climanager-onboarding) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
