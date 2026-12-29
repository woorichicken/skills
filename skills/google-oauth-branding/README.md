![google-oauth-branding. Your name on the door.](https://raw.githubusercontent.com/woorichicken/skills/HEAD/assets/covers/google-oauth-branding.jpg)

# google-oauth-branding

**Make Google sign-in show your name, logo and domain instead of your provider’s.**

```bash
npx skills add woorichicken/skills@google-oauth-branding
```

Three different settings control what people see. Fixing one does not fix the others.

| What looks wrong | What controls it |
| --- | --- |
| App name, icon or policy links | Google Auth Platform branding |
| The popup shows `<project>.supabase.co` | The origin and redirect address of the sign-in request |
| People land on a `vercel.app` address after signing in | Your app’s return rules and the provider’s callback settings |

The skill finds which one is wrong, helps you change it, then checks the real popup and the signed-in session.

## Try it

- “Google sign-in says supabase.co. Show our domain.”
- “The consent screen has the wrong logo.”

## Requirements

Node.js 20+, curl and the [Aside](https://aside.com) CLI, which reads the real popup in a signed-in browser. You need access to the Google Cloud project. Publishing the app and accepting terms stay with you. The skill is written in Korean.

## 한국어

Google 로그인 창에 `supabase.co` 같은 공급자 주소가 보이거나 앱 이름·로고가 어긋날 때, 원인이 되는 설정을 가려서 고치고 실제 팝업으로 확인합니다. 「구글 로그인에 supabase가 떠」라고 하면 됩니다.

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/google-oauth-branding) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
