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

---

[Full instructions](SKILL.md) · [Share this skill](https://www.skills.sh/woorichicken/skills/google-oauth-branding) · [All skills](https://github.com/woorichicken/skills) · [MIT](https://github.com/woorichicken/skills/blob/main/LICENSE)
