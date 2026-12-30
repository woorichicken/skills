# woorichicken skills

[![skills.sh](https://skills.sh/b/woorichicken/skills)](https://skills.sh/woorichicken/skills)

Agent skills I use on real projects every day and keep fixing. Only the ones other people can use as they are end up here.
They work with Claude Code and Codex, and you can install just the ones you need.

Dated notes inside the skills are records of failures that really happened. They are there to show why a rule exists.

## Skills

### Explaining and repository docs

| Skill | Use it when |
| --- | --- |
| [`eli5`](skills/eli5/README.md) | You need to explain complex code, a system or an outage to someone new. It makes one HTML page of large SVG diagrams and short text, then takes comments on each panel for the next version |
| [`curate-repository-ops`](skills/curate-repository-ops/README.md) | You are setting up or checking a repository's `CLAUDE.md`, `AGENTS.md`, `docs/` and scripts. It finds broken links, stale docs and misplaced files |

### Web development

| Skill | Use it when |
| --- | --- |
| [`google-oauth-branding`](skills/google-oauth-branding/README.md) | Google sign-in shows a provider address such as `supabase.co` or `vercel.app`, or the wrong app name or logo. It finds the cause, then checks the branding settings and same-origin sign-in |
| [`posthog-analytics`](skills/posthog-analytics/README.md) | You are adding PostHog to a Next.js app. It keeps development traffic out of production numbers and checks that events really arrive |
| [`web-favicon`](skills/web-favicon/README.md) | A favicon is missing, still the default, or will not change. It builds the set from your existing logo and checks what the browser really receives |

### Sharing

| Skill | Use it when |
| --- | --- |
| [`quick-share`](skills/quick-share/README.md) | You want to send someone a link to a report or gallery you just made. It creates a public address that lasts 60 minutes, with no account needed |

### Code and screen review

| Skill | Use it when |
| --- | --- |
| [`beastbane`](skills/beastbane/README.md) · [demo](https://github.com/woorichicken/beastbane#two-patches-which-one-ships) | A new model is out and you want it to go over existing code again. It reproduces missed bugs, then checks that what worked before the fix still works |
| [`kucharski-ux-eye`](skills/kucharski-ux-eye/README.md) · [before and after](https://github.com/woorichicken/kucharski-ux-eye#readme) | An AI-made dashboard looks off. It measures why through 10 lenses, then fixes it |

### Running several agents

These work with the [CLI Manager](https://github.com/woorichicken/CLI_manager) app for macOS.

| Skill | Use it when |
| --- | --- |
| [`climanager-session`](skills/climanager-session/README.md) | You want to run a coding agent in a terminal you can see inside the app |
| [`climanager-onboarding`](skills/climanager-onboarding/README.md) | You are connecting the app for the first time. Needs `climanager-session` |
| [`climanager-team`](skills/climanager-team/README.md) | You want a folder for running many agent sessions as a chief, project leads and workers. Needs `climanager-session` |
| [`climanager-plugin`](skills/climanager-plugin/README.md) | You are building or checking a plugin for the app |

## Install

Use the [`skills`](https://skills.sh) CLI.

```bash
# Choose from a list
npx skills add woorichicken/skills

# Install one directly
npx skills add woorichicken/skills@eli5

# Only show what is available
npx skills add woorichicken/skills --list
```

One command per skill:

```bash
npx skills add woorichicken/skills@eli5
npx skills add woorichicken/skills@curate-repository-ops
npx skills add woorichicken/skills@google-oauth-branding
npx skills add woorichicken/skills@posthog-analytics
npx skills add woorichicken/skills@web-favicon
npx skills add woorichicken/skills@quick-share
npx skills add woorichicken/skills@beastbane
npx skills add woorichicken/skills@kucharski-ux-eye
npx skills add woorichicken/skills@climanager-session
npx skills add woorichicken/skills@climanager-onboarding
npx skills add woorichicken/skills@climanager-team
npx skills add woorichicken/skills@climanager-plugin
```

After that, ask your agent in plain words: “Explain how this module works, with pictures”, “Tidy up this repository's docs”, or “Google sign-in shows supabase.co”.

Some skills are written in Korean. Each skill's README says so under Requirements.

## Requirements

- Node.js 20 or later, for the check scripts inside the skills
- `eli5`, phone-width check: [`agent-browser`](https://github.com/vercel-labs/agent-browser). Without it, only that check fails
- `google-oauth-branding`, sign-in popup check: the [Aside](https://aside.com) CLI, which drives a signed-in browser
- `posthog-analytics`: a PostHog account and `posthog-cli`
- `quick-share`: Cloudflare Drop, no account needed
- `climanager-*`: the [CLI Manager](https://github.com/woorichicken/CLI_manager) app for macOS

No keys or tokens are included. Set your own as environment variables.

## Before you run them

- `google-oauth-branding` changes Google Cloud Console settings, and `posthog-analytics` changes your PostHog project and app code. Read each `SKILL.md` first.
- Anyone can open a `quick-share` address for 60 minutes. Do not upload files that contain secrets.

## Skills that moved here

`beastbane`, `kucharski-ux-eye` and `climanager-*` had their own repositories until 2026-12-27. Those are now archived and read-only, and updates only land here. If you installed from an old repository, install again with the commands above. Please leave issues and suggestions here too.

## Credits, security and license

Please report security problems through “Report a vulnerability” in this repository's Security tab, not in a public issue.

- `eli5` was written from scratch, with the idea taken from the [Anthropic community eli5](https://github.com/anthropics/claude-plugins-community/tree/main/eli5) (Apache-2.0, a 10-line instruction). No text was copied. See [origin.md](skills/eli5/references/origin.md).
- `eli5` uses [stack-diagram](https://github.com/caru-ini/stack-diagram) (MIT) for architecture diagrams if you have it. It is not included here.

[MIT](LICENSE)
