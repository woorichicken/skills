# Supabase + GIS same-origin 패턴

## 브라우저

GIS Web client script를 로드하고 공개 Web client ID로 button을 렌더한다. callback에서 받은 credential을 같은 origin 서버 route에만 보낸다.

```ts
await fetch("/api/auth/google", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ credential, next }),
});
```

access token, refresh token, client secret을 localStorage나 요청 로그에 두지 않는다.

## 서버

```ts
const origin = request.headers.get("origin");
if (!origin || origin !== new URL(request.url).origin) return forbidden();

const { error } = await supabase.auth.signInWithIdToken({
  provider: "google",
  token: credential,
});
if (error) return unauthorized();

const { data } = await supabase.auth.getUser();
if (!data.user || !isGoogleAuthUser(data.user)) {
  await supabase.auth.signOut();
  return unauthorized();
}
```

그 뒤 profile/project bootstrap을 실행하고 서버 allowlist를 통과한 `next`만 반환한다.

## 보호 경계

Supabase에는 과거 email/password session이 남아 있을 수 있다. GIS route만 Google을 확인하면 기존 세션으로 JSON API를 직접 부를 수 있다.

공용 `getGoogleAuthUser`/`isGoogleAuthUser`를 두고 다음에서 재사용한다.

- framework proxy/middleware
- server component/session helper
- proxy matcher가 제외하는 API route
- server action

## 기존 callback

전환 중에는 기존 `/auth/callback`을 rollback용으로 유지해도 된다. 그러나 로그인 버튼이 더 이상 redirect OAuth를 시작하지 않는지 source audit과 실제 popup URL로 확인한다.
