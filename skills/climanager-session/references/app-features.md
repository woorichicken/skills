# App features in detail

The rows of the feature map in [`SKILL.md`](../SKILL.md) that need more than one line. Each section
names the CLI Manager version it needs; an older app answers with `no_route` (exit 1).
API contract: [control-api.md](https://github.com/woorichicken/CLI_manager/blob/main/docs/architecture/control-api.md).

## Inbox (app 1.18+)

| Kind | When |
| --- | --- |
| `login` | sign-in, 2FA, CAPTCHA — anything the user has to do in a browser |
| `review` | look at a result — a page, a screenshot, a PR (put it in `--url`) |
| `question` | a decision you can't make (scope, anything hard to undo) |
| `other` | anything else that needs the user |

- One line, up to 200 characters (longer is cut, newlines become spaces). Say what to do and how to
  tell you it's done.
- `--url` must be absolute; `javascript:`, `data:` and similar are refused (exit 1). Whether a click
  opens it follows the terminal link rules: web, file and editor links, plus app schemes the user added
  under Settings > Terminal.
- Keep the question in the terminal too — the inbox only says *where* someone is waiting.
- Read state: before 1.22 opening the session marked a request read; from 1.22 only ✓ or *Mark all
  read* by the user, or `clim inbox read <id>` by you.
- Requests are kept across restarts (up to 200) and deleted with their session.

## Session folders (app 1.21+)

*All sessions* in the sidebar has session folders, separate from workspace folders. A session is in at
most one folder.

| To | Run |
| --- | --- |
| list folders and their sessions | `clim folders` |
| create (an existing name is returned, so repeating is safe) | `clim folder new "<name>"` |
| rename · delete (sessions stay, only membership goes) | `clim folder rename <folder> "<new>"` · `clim folder rm <folder>` |
| put a session in · take it out | `clim folder put <session> <folder>` · `clim folder out <session>` |
| open straight into one (created if missing) | `clim open <path> --session-folder "<name>"` |

- `<folder>` is an id or a name (case ignored). Two folders with the same name → refused; use the id
  from `clim folders`.
- Folder changes are labels only: no AI mark, no Related pair. The sidebar follows without a reload.
- Expanded/collapsed is the user's view state and not in the API.

### Grouping what one session opened

`clim group [<session>]` collects the live sessions that one session opened (default: the session you
are in) into a folder named `Group: <that session's name>` (`--name` to choose another). It needs at
least `CLIM_GROUP_AT` (default 5) such sessions; `--force` groups fewer. Sessions already in a folder
stay where they are, and sessions opened by those sessions are not counted.

`open --group <name>` puts the new session in a group folder right away. With `CLIM_AUTO_GROUP=1` in the
environment, `open` groups by itself once the opening session reaches the threshold; `--no-group` skips
it for one open.

## Related sessions (app 1.15+, readable from 1.21)

Sessions that belong together show as a tree in the sidebar (View › Tree) and in the **Map** tab
(⌘⇧L opens it around the current session; before app 1.42 this was a Related dialog). Inside an app terminal,
`clim` sends the caller's session id when opening another session. From 1.45, reading or sending input
does not create a pair. A pair the user removes stays removed.

- `clim relations <session>` shows incoming and outgoing links, including older connections and manual pairs.
  `clim relations current` uses the local terminal's `CLIMANAGER_SESSION_ID`. Pass the id explicitly with `--on`.
- `clim relate <parent> <child>` (1.45+) puts a session you did not open under another one, for example when you take
  over its work. The app refuses a loop (`would_loop`) and a pair the user took apart (`removed_by_user`).
  `clim unrelate <a> <b>` removes only pairs the API made. Both edit this Mac, or the Mac named with `--on`.
- **Handing over to a new session**: open the successor `B`, then `clim close <A> --hand-to <B>` — A's
  pairs are copied to B, then A closes. If B doesn't exist nothing is closed.

## Role and tags (app 1.38+)

A name says what a session is doing. A **role** (`lead` · `work` · `talk` · `watch`) says what kind of session it is, and
**tags** group a batch. They show in the sidebar and are what `notice`, `hooks` and `sessions` select by.

```bash
clim open ~/code/api --agent claude --name "fix login" --role work --tag release
clim label <session> --add-tag release        # --tag replaces the whole list, --clear-tags empties it
clim sessions --all --role work --tag release
```

An older app ignores these fields and answers with every session, so `clim` checks the version first.

## Checklists (app 1.24+)

The Checklists tab holds every list, and the app header shows a chip for one of them (done/total · deadline). A list
belongs to no session, so it survives closing them — use it for the plan of a batch, where the user can see it without
reading your replies. From app 1.68 a finished list leaves the header and stays in the tab.

| To | Run |
| --- | --- |
| open lists (`--done` · `--all` · `--project <workspace>`) | `clim checklists` |
| create — items after the title | `clim checklist new "<title>" "<item>" "<item>" [--due YYYY-MM-DD] [--project <workspace>]` |
| show · add items | `clim checklist show <list>` · `clim checklist add <list> "<item>"…` |
| check · uncheck | `clim checklist check <list> <n>…` · the same with `--undo` |
| change title, deadline, project (`none` clears) | `clim checklist edit <list> --title "…" --due none` |
| reword an item, keeping its place and tick | `clim checklist rename-item <list> <n> "<text>"` |
| replace the tags (1.67+) · filter | `clim checklist tag <list> <tag>…` or `--clear-tags` · `clim checklists --tag <tag>` |
| put a list first (1.68+) | `clim checklist star <list>` · the same with `--undo` |
| delete an item · the whole list | `clim checklist rm-item <list> <n>` · `clim checklist rm <list>` |

- `<list>` is an id prefix or the title (case ignored). `new` with the title of an open list reuses it
  and adds only the missing items, so repeating is safe.
- Items are numbered from 1; numbers don't change until an item is deleted.

## Splitting a conversation — `clim fork` (app 1.31+)

Only when the user **explicitly** asks ("split this into a new session"). Same as **Reply in thread** in the
Chat view.

```bash
node "$CLI" fork --message "Continue only the auth part here"     # the session you're in, whole conversation
node "$CLI" fork <session> --excerpt --message "…"                # a fresh agent with the last turns copied in
```

- Whole conversation (default): Claude `--resume <id> --fork-session`, Codex `fork <id>`, keeping the
  user's own start command. Turns after the chosen reply come along too.
- `--excerpt`: a fresh agent whose first message is the last ≤6 turns (the user's words and the final
  answers, secrets masked) followed by `--message`. A copy, not a summary.
- `--message` is typed once the agent is up, so quoting is not an issue. `--turn <n>` picks another reply.
- The new session opens **in the background** as `<name> · thread` (`· fork` before app 1.39) in the same workspace and folder, and
  becomes a Related child. Give the user the session link from the output.
- Refused: no conversation yet, or that turn is not a reply (409); unknown session (404).

## Bots and Loop projects

- `clim bots` (1.53+) shows open items and how many need attention. Use the bot's screen (1.58+)
  for its notes, files and jobs. Webhooks can wake a bot, so leave setup to the owner. Keep ownership
  information in the Owner section of its memory (1.57+). From 1.66, copies of a bot's notes on
  other Macs in its group are read-only. Edit at the source.
- For a checklist question (1.61+), check delivery on the item before repeating an answer. A saved
  answer can still be waiting for the session to receive it.
- `clim loops` (1.40+) lists Loop projects and their ids. With 1.61+, `clim loop new <workspace>`
  starts Claude Code, `loop start <id>` resumes a stopped Loop and `loop restart <id>` ends the current
  terminal first. Each accepts `--prompt "…"`. Check `loops` for a problem after startup.
  `loop rm <id>` ends the terminal and removes the Loop entry. The folder and conversation stay.

## On a schedule — `clim cron` (Autocron, app 1.34+)

Jobs the app runs on a schedule, instead of launchd, crontab or a `/loop` nobody can see. **Loop › Autocron**
in the app shows the same list.

```bash
node "$CLI" cron new "Morning check" --schedule "0 9 * * 1-5" --cwd ~/code/api --agent claude --prompt "…"
node "$CLI" cron new "Nudge the loop" --mode attach --loop <loop project id> --schedule "@hourly" --prompt "…"
node "$CLI" crons     # next run · last run · problems
node "$CLI" cron show|edit|run|runs|pause|resume|rm <job>
```

- Five-field cron in the Mac's **local time**, or `@hourly`/`@daily`/`@weekly`/`@monthly`. A schedule
  that never matches (30 February) is refused.
- Runs missed while the Mac was off or asleep fold into one: `--missed once` (default — run once if within
  `--within <minutes>`), `skip`, or `notify`.
- **A job made through the API (clim) runs only while the Control API is on.** While it's off the job
  doesn't run and isn't caught up later; the list shows why. Jobs made in the app window always run.
- Names are unique (case ignored). An `attach` run types nothing if the loop's input box already has
  text or a question is on screen — it records `failed` instead.
- `cron edit <job> --within 30` preserves the missed-run policy. Editing only `--missed` keeps the window.
  From 1.63, `--owner-bot <name>` on a new-session or attached job lists it on that bot's screen without
  waking it. Use `--owner-bot none` to remove the label.
- For an existing bot prompt job (1.59+), `clim cron expect <full-id>` prints a JSON snapshot of the
  job, last run and session control. Review it, then pass it verbatim to `clim cron run <full-id> --expect "$snapshot"`.
  The target must advertise `cron-run-expect`. On exits 16 or 17, stop. A condition can change even
  after the text was typed, so leave the draft alone.
- `cron run` exits 1 when the run failed. Make test jobs with `--off` and remove them afterwards.

## Remote hosts (app 1.43+)

With app 1.65+, `hosts check` can return a partial result. A missing field means **not checked**,
whereas a null version means the program was absent. Text output exits 1 on an incomplete check.
For `--json`, inspect `check.incomplete`.

A session can run on another machine. The app ssh-es there and runs the command inside a tmux session on our own socket,
so the agent keeps working when the connection drops or this Mac sleeps; the app reconnects to the same session. The session
sits in the same sidebar with a small host mark.

```bash
clim hosts                                   # Settings > Remote hosts (app 1.45+): on/off, target, folder, account, who added it
clim hosts check "Build box"                 # one ssh (~25 s): connected · tmux · claude · codex · login · each token
clim open ~/proj --host "Build box" --agent claude --prompt "run the tests"   # the entry's folder and account are used
clim open ~/proj --host build-box --remote-cwd ~/work/app --command sh       # a plain ssh alias works too
```

- **What to use it for**: work that needs that machine — a GPU box, a Linux build, a server's logs, a long job that should
  not stop when the laptop sleeps. Open it, give the first prompt, and come back later; `read`, `wait` and `send` work as on
  any session, and so does Chat for Claude.
- The folder argument is still this Mac's workspace for the sidebar; the work happens in `--remote-cwd` (or the entry's
  folder, or the remote home).
- **Claude account**: an entry can carry one — none, *follow aswap* (the active account on this Mac when the session opens),
  or a fixed token name. The token itself lives only on the host (`~/.config/climanager-tokens/token-<name>`, 0600); the
  app knows only the name, and the session keeps the account it got when it opened. Over ssh the macOS keychain is locked,
  so a host without a token file shows "not logged in" in `hosts check`.
- **Editing the list (app 1.47+)**: `clim hosts add <name> <target> [--folder <dir>] [--account none|aswap|<token name>] [--off]`,
  `clim hosts edit <name> [--name …] [--target …] [--folder …|--folder=] [--account …] [--on|--off]`, `clim hosts remove <name>`.
  The target is an ssh alias, `user@host`, `host:port` or `user@host:port`, with the same checks as Settings (nothing that
  starts with `-`, no shell characters). Hosts the API added show *Added by API* in Settings. **App 1.48 and older change and
  delete only those**: a host the user added answers `403 added_by_user`, so ask the user or update the app. **App 1.49+ edits and
  deletes any host.** Turning a host off or deleting it never touches open sessions; it only stops new ones (`409 host_disabled`).
- Before 1.43 the app ignores `--host` and would run the command on this Mac, so `clim` checks the version first.
- Not on remote sessions yet: Reply in thread and `@` files. File links open a copy from the host (1.53+) and attachments
  are copied to it (1.57+). The `/` menu shows the host's own skills and commands, and `$` its Codex skills (1.68+).

## Sessions in the other Mac's CLI Manager (app 1.49+)

By default a remote session runs in tmux on the other machine and this Mac's app shows it. With **Sessions from other Macs**
the session instead runs in the **other Mac's own CLI Manager**, so it stays when the sending Mac sleeps or is switched off.

```bash
clim other-macs on                         # on the Mac that RECEIVES sessions — off by default; read only without a word
clim hosts edit "Build box" --cli-manager  # on the Mac that SENDS — new sessions for this host go to that Mac's CLI Manager (--tmux goes back)
clim hosts check "Build box"               # adds a line: that Mac's CLI Manager version and whether it can take a session from here
```

- `--cli-manager` / `--tmux` also work on `hosts add`. Both together is a usage error.
- The check line says `ready` when it can. Otherwise: the app is not running there or the switch is off on that Mac (`no-daemon`),
  or that Mac's CLI Manager is too old (update it), or its terminal host refused or did not answer.
- Turning the switch off leaves sessions that already run there as they are; it only stops new ones.
- An older app drops `--cli-manager` without a word, so `clim` checks the version first.

## One command on another Mac — `--on` (app 1.53+)

`clim --on <host> <command> …` passes **one call** to the Control API of CLI Manager on another Mac. Nothing is opened: this
Mac's app runs ssh and asks that Mac's app. `open --host` is different — it has this Mac's app open a session in tmux on the
other machine.

```bash
clim --on "Build box" crons                # that Mac's Autocron jobs
clim sessions --all --on "Build box"       # --on may stand anywhere on the line
clim --on "Build box" notice list          # the version gate measures THAT Mac's app, not this one
```

- `<host>` is an **enabled** Settings > Remote hosts entry — its id, name or target. A bare ssh alias that is not in the list is
  refused (`unknown_host`), unlike `open --host`.
- The other Mac needs CLI Manager running with its Control API on. Only **this** Mac's app needs 1.53+ (it does the passing on);
  the command itself needs the version it always needs, measured on the other Mac's app.
- After the word `hosts` a bare `--on` is the enable flag (`hosts edit … --on`). To forward `hosts` write `clim --on <host> hosts`
  or `clim hosts --on=<host>`.
- Refusals and what to do: `remote_api_off` (app not running there or its API is off — turn it on there) · `ssh_failed`
  (`clim hosts check <name>`; it must connect without a password) · `remote_token_rejected` (restart the app there) ·
  `remote_timeout` (30 seconds — for a long `wait`, run clim in a session on that Mac) · `forwarded_call` (a call that came
  from another Mac is not passed on again — call that host from a Mac that lists it) · `remote_redirect` (the other Mac tried
  to send the call elsewhere; it was not followed — check its app version) · `host_disabled` · `unknown_host`.
- A call is limited to the other Mac's REST routes; `clim wait` and other long calls hit the 30-second limit.

## App settings (app 1.52+)

```bash
clim settings                              # every key: value, and open / locked / read-only
clim settings controlApi                   # one key, with the reason when it is locked
clim settings set newSessionView=terminal portFilter='{"enabled":false}'
```

- The values are the ones Settings shows, and a change goes through the same path as Settings > Save, so open windows follow.
- A value is JSON; when it is not valid JSON it is sent as text. An object is merged one level deep; `null` puts the default back.
- **All or nothing**: if one key is locked, unknown or has a bad value, nothing in the call changes (exit 1 with the app's message).
- `locked` and `read-only` keys carry a reason (for example anything that would open a server beyond this Mac). An `open` key can
  still have locked fields — `clim settings <key>` lists them (the API's own on/off and port, for instance).
- Some settings have their own route and are listed at the end (the remote hosts, sessions from other Macs, the Claude account on
  this Mac); `settings set` refuses them and names the route — use `hosts` and `other-macs` for those.

## Quick replies and keyboard shortcuts (app 1.61+)

Use `clim quick-replies` for ids, text and colors. The app allows up to eight replies. Positions
start at 1. Editing text changes the id, so read the list again before another change.

```bash
clim quick-replies add "Continue" --color green --at 1
clim quick-replies edit <id> --text "Continue with tests" --color none
clim quick-replies rm <id>
clim shortcuts
clim shortcuts set <action> mod+shift+u
clim shortcuts reset <action>
```

Pick an action from `shortcuts`. Use `none` to clear its binding and `reset` to restore the default.
Use `--on <host>` to change an individual item on another Mac with the same API. Confirm the target
and the intended change with the user first.

From app 1.68 a Mac can use the list of another Mac in its group (Settings > Chat > *Quick replies from*). While it
does, its own list is kept but cannot be edited here. Edit it on the Mac it comes from.

## Text hooks (app 1.67+)

Words the app adds to **Claude Code** when a session starts and right after its conversation is compacted, so a rule
survives the compaction. A hook only adds text. It cannot run a command.

```bash
clim hooks                                                      # who gets each one, on which Macs, and what is behind
clim hooks add "House rules" --text "Read @~/notes/rules.md" --all
clim hooks add "Release" --text "Do not push until the tag is out" --tag release --when compact --mac all
clim hooks mute "Release"                                       # pause it on this Mac only
clim hooks rm "Release"                                         # everywhere it reaches; undo brings it back for 7 days
```

- Who: `--all`, or any mix of `--bot`, `--role`, `--tag`. `--session` works for a hook that stays on this Mac.
- Where: `--mac this` is the default. `--mac all` reaches every Mac in the group, including one that joins later.
- `@~/path` in the text is read from **each Mac's own file** every time. A hook may hold up to 8,000 characters with its files.
- Turning a hook on, off or away changes what other sessions are told. Do it only when the user asked.
- Each change is sent once with the revision just read. If it changed meanwhile, `clim` shows the current text and stops.

## What Chat hides (app 1.67+)

Settings > Chat can show, dim or hide routine messages, by kind and by text. **Only the view changes.** The agent still gets
every message and the record keeps it.

```bash
clim hide                                                       # the six kinds and the text rules
clim hide autocron dim                                          # notice · autocron · finished · hook · taskResult · other
clim hide rule add "Build reports" --text "[Build]"             # messages that start with it; --match contains for anywhere
clim hide preview "[Build] ready"                               # how one message would show; saves nothing
```

The longest matching text wins, and a rule goes before a kind. The words of a rule can be read on connected phones and
through the API, so keep secrets out of them.

## Session notices (app 1.53+)

A notice is a situation a person sets for several sessions at once — "use the work account today", "do not push until the
release is cut". The app types it **once** into each target **agent** session when that session is at rest (not working, no
question on screen, nothing in the input box), as one line `[Notice · until MM-DD] <text>` plus a reminder that no reply is needed.
With `--request-reply` (1.67+) the line asks for an answer after the current task instead.
Shell sessions are skipped, and a session opened while the notice lasts gets it too.

```bash
clim notice new "Use the work account for everything today" --all
clim notice new "Hold pushes until the release is cut" --tag release --role work --until-released
clim notice new "Docs only for now" --to <session> --to <session> --days 3
clim notice list                           # per session: sent · waiting (why) · read — does not mark anything read
clim notice release <notice> --to <session> --text "Back to normal"   # end it now; only the --to sessions get a release line
clim notice rm <notice>                    # delete it and its record (lines already typed stay)
clim notices                               # the notices that apply to THIS session now
```

- **App 1.61+ defaults to all connected Macs running CLI Manager.** Use `--mac this` for this Mac
  only, `--mac all` for all, or repeat `--mac <name>` to include selected Macs alongside this one.
  Folder targets stay local. Specific sessions receive notices on the Mac where they run.
  Older versions cannot select Macs, so `clim` refuses an explicit `--mac` there.
- Who: `--all`, `--to <session>` (repeat or comma-separate), `--folder <session folder>`, `--tag <tag>` (repeatable), `--role <lead|work|talk|watch>`.
  Tags and roles are the labels a session carries (app 1.38+). Give at least one; with none nothing is sent.
- How long: `--days N` (1 = today only, the default), `--until YYYY-MM-DD`, or `--until-released`. Give only one.
- **Read yours at the start of a session and after the conversation is compacted** with `clim notices` — inside a CLI Manager
  terminal it is your own session. The app records the session as having read them; `--session <session>` does the same for that
  session, so to look without marking use `notice list`. Treat a `[Notice · …]` line that arrives as input the same way: act on
  it, and answer only when it ends with a request to reply.
- To make this automatic, add one line to your session policy file (`prompts/session-policy.example.md`), for example:
  "At the start and after a compaction, run `clim notices` and follow what it says; a line that begins `[Notice` is a notice, not a question."
- An app older than 1.53 has no `/v1/notices`, so `clim` stops before the call and names the version.

