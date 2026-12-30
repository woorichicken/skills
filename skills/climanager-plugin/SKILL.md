---
name: climanager-plugin
description: >-
  Build, check and install a CLI Manager plugin (app 1.40.0+): scaffold a plugin folder from a template, check its
  climanager-plugin.json against app 1.68.0, run its server the way the app does (Chat menus, usage readings, an
  error for unknown methods, ending when stdin closes), then install it from Settings › Plugins and share it from GitHub.
  Use when the user asks for "a CLI Manager plugin", "an extension for CLI Manager", "a header button / tab page in CLI
  Manager", "a group in the Chat @ menu", "check my plugin", or edits climanager-plugin.json. Driving sessions in the app
  is the climanager-session skill, not this one.
---

# CLI Manager plugin

A plugin has a `climanager-plugin.json` file at the root of its folder. Since app 1.63, the manifest must be a regular
file of at most 256 KB. The app rejects symbolic links for this file. Choose the parts your plugin needs.

| Part | What it does | Runs where |
| --- | --- | --- |
| `server` | answers calls from Chat menus, the panel and Usage | a process on the Mac — the app's own executable as Node 22, **with your account's rights** |
| `panel` | a page as a tab in the main tab row or a split pane; each plugin with a page gets its own header button | a sandboxed frame on `climanager-plugin://` — opaque origin, no app API |
| `mentions` | a group in Chat under `@` or a custom character | the server answers `mentions.search` |
| `usage` | usage figures for the Mac status bar and the list on Mac and phone (app 1.65+) | the server answers `usage.read` |

The contract lives in the app: [docs/architecture/plugins.md](https://github.com/woorichicken/CLI_manager/blob/main/docs/architecture/plugins.md)
(manifest, server lines, panel bridge, install and update) and the reasons in
[decision 0016](https://github.com/woorichicken/CLI_manager/blob/main/docs/decisions/0016-plugins-run-trusted-beside-the-app.md).
A working example: [`tests/fixtures/plugins/hello-todos`](https://github.com/woorichicken/CLI_manager/tree/main/tests/fixtures/plugins/hello-todos).
If this file and those disagree, they are right.

## Steps

```bash
P=<this skill>/scripts
node $P/new-plugin.mjs <folder> --id <id> --name "<Name>" [--title "<Tab title>"] [--no-panel] [--no-mentions] [--network api.example.com]
node $P/check-plugin.mjs <folder> --app-version 1.68.0 --run [--call <method>='{"json":1}']   # 0 pass · 1 problem · 2 usage
```

1. **Scaffold** — an empty folder only. You get `server.mjs` (a dependency-free readline loop that ends when stdin closes)
   and `panel/` (calls the server every 5 s).
2. **Edit** — add server methods; call them from the panel with `window.climanager.call('<method>', params)`.
3. **Check** — The checker applies the 1.68.0 manifest rules, verifies that `server` and `panel.entry` are files inside
   the folder and checks the 5,000-file cap. `--app-version` tests `requires.climanager` and sets the server's
   `CLIMANAGER_APP_VERSION`. With trusted code, add `--run` to check the declared methods (`mentions.search` within
   1.5 s, `usage.read` within 15 s), any extra `--call` within 15 s, an `error` for an unknown method, and **exit within
   2 s of stdin closing**. To compare the parser against app source, point `CLIMANAGER_REPO` at a 1.68.0 checkout and
   run `node --test scripts/manifest.test.mjs` in this skill folder.
4. **In the app** — CLI Manager 1.40.0 or later. Settings › Plugins: turn the global switch on (off by default) → From a
   folder… → read the warnings and file list → Install. The plugin's header button opens its tab. After editing, press
   **Restart** on its row (a folder plugin runs where it is). Its log — the server's stderr and any non-JSON stdout, last 200
   lines — is on that row.
5. **Share** — keep the manifest at the repository root. Paths such as `"server": "plugin/server.mjs"` can point into a
   subfolder. A GitHub install pins `owner/repo` to a commit and runs no build or `npm install`. Bundle outside dependencies.
   Check for update shows the diff. To appear in Settings › Plugins › Browse (app 1.43+), add the GitHub topic
   `climanager-plugin` to a public repository. Listings are unreviewed.

## Chat menus

By default, `"mentions": { "title": "Issues" }` adds a group under `@`. In app 1.55+, add `"trigger": "&"` inside
`mentions` to open that group with `&` at the start of a message or after a space. Choose from `&`, `%`, `+`, `=`,
`^`, `;` or `|`. An explicit `@` or `null` keeps the default. Earlier apps ignore the custom character and use `@`.

The server receives `mentions.search` with `{ query, session }` and returns up to eight rows with a `label` and optional
`id`, `detail` and `text`. Picking a row inserts its `text` (or `label`) without sending. **In app 1.66+, phone Chat opens
both the connected Mac's plugin groups under `@` and its custom character menus. Panels appear only on the Mac.**

## Usage provider (app 1.65+)

Add `"usage": { "title": "Budget" }` and `"requires": { "climanager": ">=1.65.0" }` to a manifest with a `server`.
The app requires a nonempty title and keeps the first 40 characters after collapsing whitespace. The first enabled
provider in install order receives `usage.read` with `{}`. Return a result like this for an empty reading.

```js
const result = { readAt: new Date().toISOString(), services: [] }
```

For a reading with data, each service needs a `name` and `rows`. Each row needs `windows`, for example
`[{ "label": "Day", "usedPercent": 42, "resetsAt": null }]`. Use ISO 8601 timestamps with a time zone.
See the [usage format](https://github.com/woorichicken/CLI_manager/blob/v1.68.0/docs/architecture/plugins.md#usage)
for limits and optional fields. Usage alerts and `/v1/usage` still use the app's own tracker.

## Manage plugins with the Control API

Enable the API in Settings › Agents. In app 1.56+, use MCP `plugin_install` or `POST /v1/plugins/install` with either
an absolute `folder` path or a GitHub `repo`. A `202 awaiting_approval` response opens a preview. **The person must press
Install.** Check `GET /v1/plugins` or `list_plugins` for the result. Use `plugin_restart` or `POST /v1/plugins/<id>/restart`
to reload a folder plugin. Use `plugin_set_enabled` or POST to `…/enable` or `…/disable` for its own switch.

From app 1.48, read up to 200 recent lines with `plugin_log({ plugin_id, lines: 50 })` or
`GET /v1/plugins/<id>/log?lines=50`, even after a crash. Look for `[panel]` errors and `[app]` lifecycle notices.

## Panel feedback — reading it and answering (app 1.48+)

The person picks a spot in your panel with the speech-bubble button in the plugin's tab header (or your panel's own
`window.climanager.feedback.open()`) and writes one line. One item = the spot (CSS selector and its text, plus a picture
when the app could take one) + the person's words + the plugin's last 20 log lines at that moment + the time + the plugin
version (folder or pinned commit). It is kept on this Mac only (`userData/plugin-feedback/<id>/`); the plugin folder and the
panel cannot read it. A folder install has it on by default; a GitHub pin only when the manifest says `"feedback": true`
(`false` turns it off). An agent reaches it through the Control API, so the API must be on (Settings > Agents). An app older
than 1.48 answers 404 on these routes — `GET /v1/plugins` shows a `feedback` field when it is there.

1. **List** — MCP `plugin_feedback_list({ plugin_id, open_only: true })`, or `GET /v1/plugins/<id>/feedback?open=1`. Find the
   element in the panel code with `target.selector`, open the PNG at `capturePath` when there is one, read `log` for the error.
2. **Say you took it** — `plugin_feedback_working({ plugin_id, feedback_id })` (REST `POST …/feedback/<fid>/working`). The
   person's list shows "Agent working" with your session's name — it comes from the `X-Caller-Session` header, which `clim`
   and the app's terminals send.
3. **Fix it** — the panel or server code.
4. **Restart** — a folder plugin runs where it is, so the Restart button on its row (or the tab header) starts the new code.
   In app 1.56+ you can also use `plugin_restart`. Then read the log
   (`plugin_log`, `GET /v1/plugins/<id>/log`) to see there is no new error.
5. **Done** — `plugin_feedback_done({ plugin_id, feedback_id, note })` (REST `POST …/done` with `{ note }`). The note is one or
   two lines on what you changed; it shows under the item in the person's list. If it is not right the person reopens it. A done
   item cannot go back to working or done by itself — `409 feedback_done`.

## Rules

- **The server has your rights.** Keep secrets in the server, never in the panel. List where data goes in `network` — the
  person reads it before installing; the panel's `connect-src` is exactly that list (the server is not limited, so the list is
  a disclosure, not a wall).
- **End when stdin closes.** A timer or a watcher (`setInterval`, `fs.watch`) keeps Node alive — call `process.exit(0)` on
  `close`. A fourth exit inside a minute turns the plugin off and Settings shows why.
- **Start as a view.** Buttons that change state should call an existing command when the person presses them; do not write
  files other tools share.
- **Never solve or fill CAPTCHAs** in a plugin — show that it is the person's turn.
- Links inside the panel do not navigate the frame; open things through a server method.
- The timing checks can wobble on a very busy machine — if one fails, run it once more before you change code.
