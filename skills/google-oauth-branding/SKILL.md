---
name: google-oauth-branding
description: Google 로그인 화면에 supabase.co·vercel.app 같은 공급자 호스트가 보이거나 앱 이름·아이콘·정식 도메인·로그인 후 복귀 주소가 어긋날 때 원인을 구분하고, Google Auth Platform 브랜딩과 GIS same-origin ID-token 로그인을 구현·설정·배포·운영 검증한다. 사용자가 Google OAuth/GIS, 동의 화면, 로그인 팝업 로고, 앱 이름, 승인된 도메인·JavaScript origin, Supabase Google 로그인, Vercel callback, redirect URL, “supabase.io가 뜬다”, “우리 도메인으로 보이게”를 언급하면 반드시 사용한다.
metadata:
  graph:
    requires: [aside-browser]
---

# Google OAuth Branding

Google 로그인의 세 표면을 한꺼번에 맞춘다.

| 표면 | 소유자 | 흔한 오진 |
|---|---|---|
| 앱 이름·아이콘·약관 링크 | Google Auth Platform Branding | OAuth redirect만 고치면 로고도 바뀐다고 생각함 |
| 팝업에 보이는 앱 도메인 | OAuth/GIS 요청의 origin·redirect URI | Authorized domain 목록만 추가하면 Supabase 호스트가 사라진다고 생각함 |
| 로그인 후 돌아오는 주소 | 앱 `next` 정책·provider Site URL/callback | Google 설정만 바꾸면 Vercel alias 복귀가 고쳐진다고 생각함 |

브랜딩 설정만 만지지 않는다. 실제 popup URL과 서버 세션까지 검증해야 끝이다.

전제 도구는 Node.js 20+, curl, Aside CLI다. Supabase·Vercel은 해당 프로젝트에서 사용할 때만 필요하다.

## 1. 입력을 확정한다

다음 값을 저장소·배포 설정에서 찾는다. 추측하지 않는다.

- canonical app origin — 예: `https://console.example.com`
- marketing/home, privacy, terms, square icon URL
- Google Web client ID와 production/local/preview JavaScript origins
- 현재 provider(Supabase 등), 로그인 구현, callback/`next` 정책
- 운영 보호 API 한 경로와 로그아웃 동작

비밀값은 출력·문서·커밋에 남기지 않는다. Web client ID는 공개값이지만 client secret은 이 흐름에 필요 없다.

공개 자산과 client ID를 먼저 검사한다.

```bash
node <skill>/scripts/preflight.mjs \
  --app-origin https://console.example.com \
  --home-url https://example.com \
  --privacy-url https://example.com/privacy \
  --terms-url https://example.com/terms \
  --icon-url https://example.com/icon.png \
  --client-id '<web-client-id>.apps.googleusercontent.com'
```

저장소 구현도 스크립트로 감사한다.

```bash
node <skill>/scripts/audit-source.mjs --root <repo> --source-dir apps/web
```

## 2. 증상으로 소유 계층을 고른다

- 이름·아이콘이 틀림 → Google Auth Platform Branding을 고친다.
- 팝업 URL에 `redirect_uri=https://<project>.supabase.co/...` 또는 `app_domain=<project>.supabase.co`가 있음 → Supabase redirect OAuth가 보이는 것이다. 브랜딩 설정만으로 제거되지 않는다.
- callback 후 Vercel alias로 감 → 앱의 safe `next`, provider Site URL/Redirect URLs, forwarded origin을 대조한다.
- 로그인은 되지만 비-Google Supabase 세션도 보호 API에 접근함 → 로그인 route가 아니라 proxy·서버 session helper·proxy 제외 API까지 provider를 검사한다.

판정 전 실제 popup URL을 한 번 캡처한다. 로그인된 브라우저가 필요하면 `aside-browser`를 읽고, 지속되는 visible tab에서 아래 probe를 실행한다.

```bash
node <skill>/scripts/aside-popup-probe.mjs \
  --target-id <aside-target-id> \
  --app-origin https://console.example.com \
  --login-path /login \
  --protected-path /api/projects
```

## 3. 구현 경로를 선택한다

### 권장: Google Identity Services + same-origin ID token

Supabase custom domain을 쓰지 않으면서 사용자에게 Supabase hostname을 숨겨야 하면 이 경로를 쓴다.

1. 앱 origin에서 GIS button/popup을 연다.
2. 브라우저는 Google `credential`과 허용된 `next`만 same-origin POST로 보낸다.
3. 서버는 요청 Origin·payload를 검사한다.
4. 서버가 `signInWithIdToken({ provider: "google", token })`처럼 provider SDK로 token 서명·audience·만료를 검증하고 HttpOnly session cookie를 만든다.
5. Google provider user인지 확인하고 bootstrap 후 safe internal path만 반환한다.
6. 브라우저는 반환된 same-origin 경로로 이동한다.

구현 계약과 Next.js/Supabase 예시는 필요할 때만 `references/supabase-gis.md`를 읽는다.

### 대안: redirect OAuth + provider custom domain

provider custom auth domain을 이미 보유하고 비용·DNS·인증서 전환을 승인한 경우에만 쓴다. redirect OAuth를 유지하면서 provider 기본 hostname을 숨기는 정석이다. 단순 CNAME이나 Google Authorized domain 추가로는 issuer/callback hostname이 바뀌지 않는다.

## 4. Google Cloud 설정

`aside-browser`의 REPL을 사용해 로그인된 Google Cloud Console을 조작한다. 폼의 현재 값을 먼저 읽고 변경하며, 앱 게시·검증·약관 동의처럼 사람이 최종 승인해야 하는 단계는 visible tab에 남긴다.

필수 설정:

- App name, square app logo
- App home, privacy policy, terms of service
- Authorized domains와 도메인 소유권
- Web client의 Authorized JavaScript origins
- redirect OAuth를 병행할 때만 exact Redirect URIs

Authorized JavaScript origins는 아래 환경을 **각각 명시적으로** 대조한다. 하나라도 생략한 채 설정 완료라고 보고하지 않는다.

- production canonical origin
- 실제 QA에 쓰는 stable Vercel alias
- 개발 서버의 exact localhost origin과 포트
- 임의 branch preview는 wildcard origin을 쓸 수 없으므로 기본 제외하고, 꼭 필요할 때 exact origin만 한시 등록

세부 필드·Search Console/DNS 검증은 `references/google-cloud-console.md`가 원본이다.

## 5. 보안 경계

- client secret을 브라우저에 넣지 않는다.
- credential POST는 same-origin Origin 검사를 통과해야 한다.
- `next`는 알려진 내부 route allowlist만 허용한다. `//`, 역슬래시, 외부 URL을 막는다.
- 로그인 route뿐 아니라 proxy, server session helper, proxy가 제외하는 JSON API/server action도 Google provider를 강제한다.
- 비-Google 유효 세션은 보호 화면에서 로그인으로, JSON API에서 401로 처리한다.
- 테스트용 auth seam은 명시적 env에서만 활성화하고 production 경로를 약화하지 않는다.

## 6. 배포 순서

1. Google branding/origins를 먼저 준비한다.
2. 앱 env에 public Web client ID를 넣는다.
3. 코드와 provider 설정을 배포한다.
4. canonical domain이 새 배포를 서빙하는지 확인한다.
5. 실제 계정 QA가 끝날 때까지 기존 redirect callback을 rollback 경로로 보존한다.

DB migration이나 provider domain 전환이 있으면 저장소의 기존 release workflow를 따른다. 콘솔이 DB보다 먼저 배포되는 구조라면 expand migration을 먼저 적용한다.

## 7. 완료 판정

아래 모두가 있어야 완료다.

- Google popup에 앱 이름·아이콘·정책 링크가 보인다.
- popup request의 origin은 canonical app origin이고 `supabase`·임시 Vercel host 문자열이 없다.
- callback/credential 교환 뒤 canonical app origin으로 돌아온다.
- cookie-bearing 보호 API가 로그인 전 401 → 로그인 후 200 → reload 후 200 → logout 후 401이다.
- 기대 Google identity가 서버 보호 화면에 보인다.
- 자동 회귀 테스트가 Origin, malformed credential, safe `next`, 비-Google session을 막는다.

URL·아바타·“로그인됨” 문구만으로 성공이라고 하지 않는다. 서버 보호 API와 reload/logout을 함께 본다.

## 보고 형식

```text
판정: 완료 | 미완료
- 브랜딩: 이름 / 아이콘 / 정책 링크
- popup: origin / 공급자 hostname 노출
- 세션: 401 → 200 → reload 200 → logout 401
- 배포: canonical domain / tested commit
- 남은 사람 게이트: 없으면 생략
```
