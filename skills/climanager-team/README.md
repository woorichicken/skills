![climanager-team. One chief. The whole band.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/climanager-team.jpg)

# climanager-team

**Talk to one chief agent while it runs a small team across your projects.**

```bash
npx skills add woorichicken/skills@climanager-team
```

```text
you ──▶ Chief
          ├─▶ Lead: project A ──▶ work sessions
          └─▶ Lead: project B ──▶ work sessions
```

Every layer is a session you can see in [CLI Manager](https://github.com/woorichicken/CLI_manager). The skill creates one folder that outlives those sessions. It holds your projects, decisions, a daily log, and what each role may do alone or must ask about.

- it never overwrites files that already exist
- it writes only the rules you gave it
- it asks before opening the chief, because that session keeps running

## Try it

- “Set up my team.”
- “I want one agent that manages the others.”

## Requirements

[CLI Manager](https://github.com/woorichicken/CLI_manager) (macOS) and [`climanager-session`](../climanager-session):

```bash
npx skills add woorichicken/skills@climanager-session
```

## 한국어

사람은 총괄 하나와만 이야기하고, 총괄이 프로젝트별 팀장을, 팀장이 작업 세션을 여는 구조를 만듭니다. 프로젝트·결정·기록과 「혼자 해도 되는 일 / 물어야 하는 일」을 폴더 하나에 둡니다. `climanager-session`이 필요합니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/climanager-team) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
