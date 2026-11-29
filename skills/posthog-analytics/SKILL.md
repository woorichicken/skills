---
name: posthog-analytics
description: 웹 앱(Next.js)에 PostHog 제품 분석을 배선하고, 개발 서버 트래픽이 프로덕션 지표에 섞이지 않게 런타임 게이트를 걸고, 로그인 사용자를 identify 로 묶고, 실제로 이벤트가 들어오는지 posthog-cli 로 검증한다. 사용자가 "분석 넣어줘", "PostHog 붙여줘", "GA 넣을까 PostHog 넣을까", "이벤트 심어줘", "지표 보고 싶어", "누가 쓰는지 알고 싶어", "전환율 보고 싶어"라고 하거나, 새 프로젝트에 분석을 붙일 때 사용한다. **"수집이 안 된다"·"이벤트가 안 보인다" 진단에도 이 스킬을 쓴다** — headless 브라우저로는 원리적으로 검증이 안 되고 인제스천 지연이 있어서, 모르면 멀쩡한 배선을 고장으로 오진한다.
---

# posthog-analytics — 분석을 붙이고, 거짓 지표를 막고, 실제로 확인하기

이 스킬이 있는 이유는 배선이 어려워서가 아니다. **배선은 5분이고, 나머지가 전부 함정이다.**
2026-08-21 한 서비스에서 이 함정들을 순서대로 다 밟았고, 그 기록이 아래다.

## 0. GA 냐 PostHog 냐 — 먼저 이걸 정한다

제품이 **랜딩 + 로그인 뒤 앱** 구조라면 **PostHog 단독**이 기본값이다. 이유 하나가 결정적이다:
랜딩과 앱이 다른 도메인이면 GA4 는 그 경계에서 사람이 끊긴다. PostHog 는 두 앱을 한
프로젝트에 넣으면 **"랜딩 방문 → 가입 → 첫 성공"이 하나의 퍼널**로 그려진다.

| | PostHog | GA4 |
|---|---|---|
| 도메인 넘는 퍼널 | 한 프로젝트로 됨 | 사실상 불가 |
| 유저 단위 조회 | `identify` 로 됨 | 안 됨(집계만) |
| 서버 이벤트 | `posthog-node` 동일 프로젝트 | Measurement Protocol — 고통 |
| 리플레이·플래그·설문 | 같은 SDK | 없음 |
| 광고 연동(Ads·Search Console) | 없음 | ✅ |

**GA 를 추가하는 유일한 조건은 유료 광고를 태울 때**이고, 그때도 **랜딩에만** 넣는다.
로그인 뒤 화면에 광고 태그를 넣지 않는다.

## 1. 계정을 먼저 확정한다 — 여기서 제일 많이 헤맨다

**PostHog 계정이 여러 개일 수 있고, MCP 와 CLI 가 서로 다른 계정을 볼 수 있다.**
이걸 모르면 "프로젝트가 어디에도 없다"는 오진에 시간을 태운다(실제로 그랬다).

```bash
# 어떤 키가 어떤 계정인지 — 추측하지 말고 찍어본다
curl -s -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  https://us.posthog.com/api/users/@me/ \
  | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['email'], [o['name'] for o in d['organizations']])"

# 그 키의 권한 범위 (scopes:['*'] 이면 전권)
curl -s -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  https://us.posthog.com/api/personal_api_keys/@current/ \
  | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['label'], d['scopes'], d.get('scoped_organizations') or '전체')"
```

- **Claude Code 의 posthog MCP 와 `$POSTHOG_PERSONAL_API_KEY` 는 다른 계정일 수 있다.**
  MCP 에 안 보인다고 없는 게 아니다. 개인 프로젝트는 CLI 로 본다.
- **MCP 를 하나 더 등록하지 마라.** Claude Code 는 MCP 를 **URL 기준으로 dedup** 해서
  같은 `https://mcp.posthog.com/mcp` 를 두 번 등록하면 한쪽이 조용히 숨겨진다.
  두 계정을 다 봐야 하면 **MCP=한쪽 / CLI=다른 쪽**으로 나눈다.

## 2. CLI — 조회·검증은 전부 여기서

**공식은 `@posthog/cli`** 다(bin 이름은 `posthog-cli`). npm 에 `posthog-cli` 라는
**비공식 서드파티**가 따로 있으니 패키지 이름을 정확히 쓴다.

```bash
pnpm add -g @posthog/cli
# 키는 셸에 (값 중복 금지 — 기존 키를 가리키게)
export POSTHOG_CLI_API_KEY="$POSTHOG_PERSONAL_API_KEY"
```

```bash
posthog-cli api search '<정규식>'                 # 툴 찾기
posthog-cli api info <툴>                         # 스키마
posthog-cli api call organizations-list '{}'      # 키만 있으면 됨

# 프로젝트 대상 작업은 PROJECT_ID 를 매번 준다 — 키는 셸에 있어도 프로젝트는 아니다
POSTHOG_CLI_PROJECT_ID=<id> posthog-cli api call execute-sql \
  '{"query":"select event, count() as c from events group by event order by c desc"}'

posthog-cli exp schema         # 이벤트 정의 → 타입 생성 (이벤트명 오타를 컴파일 타임에)
posthog-cli sourcemap upload   # 프로덕션 에러 스택을 읽을 수 있게
```

**CLI 로 못 하는 것**(실측 2026-08-21): 카탈로그에 `organization-create`·`project-create`·
`capture` 가 **없다**. 있는 쓰기는 `project-settings-update` 수준이다.
**생성과 이벤트 전송은 curl 로 한다.** CLI 로 바꾸려다 시간 버리지 말 것.

## 3. 프로젝트 만들기 (curl)

**무료 플랜은 조직당 프로젝트 1개**라 기존 org 에 추가하면
`maximum limit of allowed projects` 로 실패한다. **제품별 조직**을 만든다 —
조직마다 무료 프로젝트 1개 + 월 1M 이벤트가 따로 생긴다.

```bash
PH="Authorization: Bearer $POSTHOG_PERSONAL_API_KEY"
ORG_ID=$(curl -s -X POST https://us.posthog.com/api/organizations/ -H "$PH" \
  -H 'Content-Type: application/json' -d "{\"name\":\"$SLUG\"}" \
  | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")
curl -s -H "$PH" "https://us.posthog.com/api/organizations/$ORG_ID/" \
  | python3 -c "import json,sys;t=json.load(sys.stdin)['teams'][0];print(t['id'], t['api_token'])"
```

## 4. 배선 — Next.js 15.3+ 는 `instrumentation-client.ts` 한 파일이면 된다

Provider 도 수동 import 도 필요 없다. 이 파일은 클라이언트 번들보다 먼저 실행된다.

```ts
// apps/<app>/src/instrumentation-client.ts
import posthog from "posthog-js";

export function isAnalyticsHost(hostname: string): boolean {
  return !(
    hostname.endsWith(".vercel.app") || hostname === "localhost" || hostname === "127.0.0.1"
  );
}

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (key && isAnalyticsHost(window.location.hostname)) {
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    defaults: "2025-05-24",
    // 조작이 많은 앱(콘솔·대시보드)은 끈다 — 한 페이지 방문에 7건씩 찍힌다.
    // 랜딩은 켠다 — CTA 가 어디서 눌리는지 자동으로 잡히는 게 이득이다.
    autocapture: false,
  });
}
```

## 5. 어디에 키를 두는가 — 이게 지표의 진실성을 정한다

| 환경 | 키 | 이유 |
|---|---|---|
| Vercel **Production** | ✅ | 여기만 진짜 사용자다 |
| Vercel Preview | ❌ | PR 미리보기는 개발자 트래픽 |
| 로컬 `.env.local` | ❌ | dev 이벤트가 프로덕션 지표에 섞인다 |
| `*.vercel.app` 별칭 | ❌ **런타임 게이트로** | ↓ |

**별칭이 특별한 이유:** `NEXT_PUBLIC_*` 는 **빌드 시점에 인라인**되는데, 별칭에는
**실도메인과 똑같은 빌드**가 붙는다. 그래서 env 로는 갈라낼 수가 없고, **런타임
호스트 분기가 유일한 방어선**이다. 그 한 줄이 느슨해지면 개발 트래픽이 조용히
프로덕션 지표로 들어간다.

env 를 넣거나 바꿨으면 **반드시 재배포**한다 — 빌드 타임 인라인이라 env 추가만으로는
아무 일도 일어나지 않는다. `vercel redeploy <배포URL>` 이면 같은 커밋을 다시 빌드하므로
미커밋 변경이 나갈 위험이 없다.

### 게이트는 검사기로 묶는다

호스트 분기 한 줄이 유일한 방어선이라면, 그 한 줄을 지키는 검사기가 있어야 한다.
피드백 위젯 같은 **반대 방향 게이트**가 이미 있으면 **상보성**으로 묶는 게 가장 강하다 —
위젯이 뜨는 곳에서 분석은 꺼지고, 분석을 켜는 곳에 위젯은 안 뜬다. 한쪽만 고치고
다른 쪽을 잊는 게 실제로 일어나는 실수다.

검사기는 **문자열을 눈으로 맞추지 말고 함수를 꺼내 실제로 실행**한다. 정규식 일치만
보면 `return true` 같은 변경을 통과시킨다. 그리고 **함수를 못 꺼내면 통과가 아니라
실패**여야 한다 — 이름을 바꾸거나 파일을 옮기면 검사가 조용히 꺼지는데, 그러면
"검사가 있다"고 세면서 아무것도 안 보게 된다.
참고 구현: 게이트 검사 스크립트(`scripts/verify-analytics-gate.mjs`)와 그 테스트를 앱 저장소에 둔다.

## 6. identify — 미루면 손해다

`identify` 를 부르기 전 이벤트는 전부 **브라우저 쿠키의 익명 ID** 에 붙는다.
같은 사람이 크롬·사파리로 들어오면 두 명으로 세고, "실패한 게 누구냐"를 못 묻는다.
**`identify` 시점에 그 브라우저의 과거 익명 이벤트가 그 사용자에게 합쳐지지만,
이미 다른 브라우저·다른 사람으로 쌓인 건 소급되지 않는다.** 늦게 넣을수록 손해다.

```tsx
"use client";
export function AnalyticsIdentity({ userId, email }: { userId: string | null; email?: string }) {
  useEffect(() => {
    if (!posthog.__loaded) return;          // 개발 호스트에선 init 을 건너뛰었다
    if (userId) posthog.identify(userId, email ? { email } : undefined);
    else posthog.reset();                    // 다음 사람이 앞사람 person 을 물려받지 않게
  }, [userId, email]);
  return null;
}
```

- **서버 라우트에서는 못 부른다.** posthog-js 는 브라우저 상태를 다룬다.
  인증 콜백이 `route.ts` 면 거기 말고 **인증된 화면의 클라이언트 컴포넌트**에 붙인다.
- 로그아웃 뒤 착지하는 화면(보통 `/login`)에 `userId={null}` 로 두면 reset 이 걸린다.

## 7. 검증 — 여기서 세 번 오진했다

**`pnpm build` 통과는 "타입이 맞다"는 뜻일 뿐이다.** 실제로 수집되는지는 따로 본다.

### ⚠️ headless 브라우저로는 원리적으로 검증할 수 없다

posthog-js 의 봇 차단 목록에 **`headlesschrome`** 이 있다. agent-browser·Playwright·
Puppeteer 로 아무리 페이지를 열어도 **이벤트가 안 만들어진다.** 이걸 모르면 멀쩡한
배선을 "안 된다"고 오진한다.

```bash
# 봇 목록 직접 확인 (버전 바뀌면 다시 본다)
grep -o 'headlesschrome' node_modules/.pnpm/posthog-js@*/node_modules/posthog-js/dist/module.js
```

### 오진하기 쉬운 것 3종 (전부 실제로 겪음)

| 증상 | 진짜 원인 | 확인법 |
|---|---|---|
| "번들에 키가 없다" | grep 패턴이 스크립트를 0개 매칭 | **대조군**으로 확실히 있는 값을 같이 찾아본다 |
| "capture POST 가 없다" | agent-browser 가 xhr/fetch 를 **아예 안 잡음**(전부 GET) | 캡처된 `resourceType` 분포를 세본다 |
| "이벤트가 0건이다" | **인제스천 지연** | 1~5분 기다렸다 다시 조회 |

**부재를 주장하기 전에 도구부터 의심한다.** "있는 걸 확실히 아는 대상"으로 그 도구가
잡히는지 한 번 돌려본다.

### 게이트를 확인할 때는 4개 호스트를 같은 조건으로 잰다

게이트는 **ON 이어야 할 곳과 OFF 여야 할 곳을 같이** 봐야 판정이 성립한다. 한쪽만 보면
"안 켜진 것"과 "게이트가 먹은 것"이 구분되지 않는다.

| 호스트 | 기대 |
|---|---|
| 실도메인(랜딩·앱) | **ON** — `us-assets.i.posthog.com/array/<키>/config.js` 요청이 있어야 한다 |
| `*.vercel.app` 별칭 | **OFF** |

⏱ **대기는 12초 이상.** 6초면 무거운 페이지(랜딩)에서 계측 청크가 아직 안 떠서 **0건이 나온다** —
실제로 이걸로 한 번 오판했다. 그리고 반대쪽(OFF 기대) 도 **같은 12초로** 다시 잰다. 조건이
다르면 ON/OFF 대조가 성립하지 않는다. 판정과 함께 **총 요청 수**를 남겨 페이지가 실제로 다
로드됐음을 보인다(예: 216건 잡혔는데 posthog 0건 → 진짜 OFF).

`config.js` 요청은 **봇 필터와 무관하게** 뜬다(init 은 UA 를 안 가린다). 그래서 headless 로도
**게이트 판정은 가능**하다 — 불가능한 건 이벤트 적재 확인이다.

### 실제로 확인하는 순서

```bash
# 1. init 이 돌았나 — 실브라우저로 접속 후 네트워크에서
#    us-assets.i.posthog.com/array/<키>/config.js 요청이 있으면 init 성공
# 2. 네트워크 경로가 열렸나 — 페이지 안에서 직접 쏴본다 (posthog-js 우회)
#    fetch("https://us.i.posthog.com/i/v0/e/", {method:"POST", ...})  → {"status":"Ok"}
# 3. 적재됐나 — 서버 쪽 진실. 1~5분 뒤.
POSTHOG_CLI_PROJECT_ID=<id> posthog-cli api call execute-sql \
  '{"query":"select properties.$host as host, event, count() as c from events where timestamp > now() - interval 60 minute group by host, event order by c desc"}'
```

`$host` 로 나눠 보면 **실도메인만 잡히고 별칭·로컬은 안 잡히는지**가 한 번에 보인다.
게이트가 제대로 걸렸는지의 최종 확인이다.

## 8. 마무리 체크리스트

- [ ] 계정·프로젝트 id·토큰을 **저장소 문서(CLAUDE.md)에 적었다** — 다음 세션이 MCP 로 찾다 헤맨다
- [ ] Vercel **Production 에만** env, 재배포까지 했다
- [ ] 런타임 게이트 + **검사기**(+ 검사기가 위반을 잡는지 보는 테스트)를 CI 에 물렸다
- [ ] `identify` 를 넣었다 (소급 불가)
- [ ] 실브라우저로 이벤트 1건 확인, `$host` 로 개발 트래픽 미유입 확인
- [ ] "headless 로는 검증 불가"를 저장소 문서에 적었다

## 아직 안 한 것 (다음에 붙일 것)

- **리버스 프록시**(`/ingest` rewrite) — 광고차단기에 `us.i.posthog.com` 이 막혀 데이터가 샌다
- **제품 이벤트 설계** — pageview 만으로는 "무엇이 성공인가"를 못 센다
- **서버 이벤트**(`posthog-node`) — 렌더 성공/실패처럼 서버만 아는 것
