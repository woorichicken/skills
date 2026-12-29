![auth-queue. Robots wait. You sign in.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/auth-queue.jpg)

# auth-queue

**One queue for the sign-in steps only a person can do.**

```bash
npx skills add woorichicken/skills@auth-queue
```

Browser agents stop at CAPTCHA, QR sign-in, phone checks and passwords. When each agent asks separately, requests overlap and nobody knows what is done.

- **Agents** add a step with the tab they prepared, then wait
- **You** see one list of what to do now
- **A watcher** reads the waiting tabs without touching them. It needs two or more signs on the page to call a step done, then tells the agent

**It never solves or types a CAPTCHA.** A person always does that.

## Try it

```bash
authq() { node "<this skill>/scripts/authq.mjs" "$@"; }
authq add --service "My login" --type login-pw --human "Log in" --lane agent-1 --tab <targetId> --ready
node "<this skill>/scripts/authq-watch.mjs"   # keep this running in another terminal
authq wait A01
```

## Requirements

- Node.js 22, with no packages to install
- the [Aside](https://aside.com) CLI, which the watcher uses to read tabs
- [CLI Manager](https://github.com/woorichicken/CLI_manager) for messages, or your own command in `AUTHQ_SEND_CMD` and `AUTHQ_INBOX_CMD`

The page rules mostly cover Korean services such as NICE, PASS and Kakao. Other sites can use `--done-text`. The skill is written in Korean.

To see the queue as a CLI Manager tab (1.40+), install this folder from Settings › Plugins › From a folder.

## 한국어

보안문자·QR·본인인증처럼 사람만 할 수 있는 단계를 큐 하나로 모읍니다. 에이전트는 넣고 기다리고, 사람은 「지금 할 것」만 보면 됩니다. 끝났는지는 감시기가 화면을 읽어 판정합니다. 보안문자를 대신 풀거나 입력하지 않습니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/auth-queue) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
