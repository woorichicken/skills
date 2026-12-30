![climanager-plugin. Build the missing piece.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/climanager-plugin.jpg)

# climanager-plugin

**Build, check and install your own CLI Manager plugin.**

```bash
npx skills add woorichicken/skills@climanager-plugin
```

A plugin can add:

| Part | Where it shows up |
| --- | --- |
| Panel | A tab or split pane on the Mac |
| Chat menu | A group under `@`, or under another character |
| Usage | Figures in the Mac status bar and on the phone |

The skill starts you from a working template. Its checker applies the app’s manifest rules and runs your server the way the app does.

```bash
node "<this skill>/scripts/new-plugin.mjs" ./my-plugin --id my-plugin --name "My plugin"
node "<this skill>/scripts/check-plugin.mjs" ./my-plugin --run
```

Then install it in the app from Settings › Plugins › From a folder.

**A plugin’s server runs with your account’s rights.** Use `--run` only on code you trust.

## Requirements

[CLI Manager](https://github.com/woorichicken/CLI_manager) 1.40+ (macOS) and Node.js. Usage needs app 1.65+. It works without `climanager-session`.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/climanager-plugin) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
