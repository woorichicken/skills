# woorichicken skills

[![skills.sh](https://skills.sh/b/woorichicken/skills)](https://skills.sh/woorichicken/skills)

제가 실제 프로젝트에서 매일 쓰면서 고쳐 온 에이전트 스킬 가운데, 다른 사람도 바로 쓸 수 있는 것만 골라 담았습니다.
Claude Code와 Codex에서 씁니다. 필요한 스킬만 하나씩 설치할 수 있습니다.

각 스킬 문서에 남은 날짜 붙은 「실측」 메모는 실제로 겪은 실패 기록입니다. 규칙이 왜 생겼는지 보여 주려고 일부러 남겼습니다.

## Skills

### 설명·저장소 문서

| Skill | 언제 쓰나 |
| --- | --- |
| [`eli5`](skills/eli5/SKILL.md) | 복잡한 코드·시스템·장애 원인을 처음 보는 사람에게 설명해야 할 때. 큰 그림 SVG와 짧은 글로 된 HTML 한 장을 만들고, 패널마다 의견을 받아 다음 판을 고칩니다 |
| [`curate-repository-ops`](skills/curate-repository-ops/SKILL.md) | 저장소의 `CLAUDE.md`·`AGENTS.md`·`docs/`·스크립트 배치를 처음 세우거나 점검할 때. 깨진 링크·낡은 문서·제자리에 없는 파일을 스크립트로 찾습니다 |

### 웹 개발

| Skill | 언제 쓰나 |
| --- | --- |
| [`google-oauth-branding`](skills/google-oauth-branding/SKILL.md) | Google 로그인 화면에 `supabase.co`·`vercel.app` 같은 공급자 주소가 보이거나 앱 이름·로고가 어긋날 때. 원인을 가르고 브랜딩 설정·same-origin 로그인을 검증합니다 |
| [`posthog-analytics`](skills/posthog-analytics/SKILL.md) | Next.js 앱에 PostHog를 붙일 때. 개발 서버 트래픽이 운영 지표에 섞이지 않게 막고, 이벤트가 실제로 들어오는지 확인합니다 |
| [`web-favicon`](skills/web-favicon/SKILL.md) | 파비콘이 없거나 기본값이거나 바뀌지 않을 때. 기존 로고로 파비콘 세트를 만들고 브라우저가 실제로 받는지 확인합니다 |

### 공유

| Skill | 언제 쓰나 |
| --- | --- |
| [`quick-share`](skills/quick-share/SKILL.md) | 방금 만든 리포트·갤러리를 다른 사람에게 링크로 보여 줘야 할 때. 계정 설정 없이 60분짜리 임시 공개 주소를 만듭니다 |

### 코드 점검·화면

| Skill | 언제 쓰나 |
| --- | --- |
| [`beastbane`](skills/beastbane/SKILL.md) · [소개와 데모](https://github.com/woorichicken/beastbane) | 새 모델로 기존 코드를 다시 훑을 때. 놓친 버그를 재현하고, 고친 뒤 원래 되던 동작이 그대로인지 확인합니다 (영어) |
| [`kucharski-ux-eye`](skills/kucharski-ux-eye/SKILL.md) · [소개와 전후 화면](https://github.com/woorichicken/kucharski-ux-eye) | AI가 만든 대시보드가 왜 보기 나쁜지 10가지 렌즈로 재고 고칠 때 |

### 에이전트 여럿 돌리기

[CLI Manager](https://github.com/woorichicken/CLI_manager) 앱(macOS)과 함께 씁니다. `climanager-*` 네 개는 영어로 되어 있습니다.

| Skill | 언제 쓰나 |
| --- | --- |
| [`climanager-session`](skills/climanager-session/SKILL.md) · [소개](https://github.com/woorichicken/climanager-session) | 앱 안에 보이는 터미널을 열고 코딩 에이전트를 돌릴 때 |
| [`climanager-onboarding`](skills/climanager-onboarding/SKILL.md) | 앱을 처음 연결할 때. `climanager-session` 이 필요합니다 |
| [`climanager-team`](skills/climanager-team/SKILL.md) | 에이전트 세션 여럿을 총괄·팀장·작업으로 나눠 굴릴 폴더를 만들 때. `climanager-session` 이 필요합니다 |
| [`climanager-plugin`](skills/climanager-plugin/SKILL.md) | 앱 플러그인을 만들고 검사할 때 |
| [`auth-queue`](skills/auth-queue/SKILL.md) · [소개](https://github.com/woorichicken/auth-queue) | 보안문자·QR·본인인증처럼 사람만 할 수 있는 단계를 큐 하나로 모아 처리할 때. 보안문자를 대신 풀지 않습니다 |

## 설치

[`skills`](https://skills.sh) CLI를 씁니다.

```bash
# 화면에서 골라 설치
npx skills add woorichicken/skills

# 하나만 바로 설치
npx skills add woorichicken/skills@eli5

# 설치할 수 있는 목록만 보기
npx skills add woorichicken/skills --list
```

스킬별 설치 명령:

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
npx skills add woorichicken/skills@auth-queue
```

설치한 뒤에는 에이전트에게 평소 말로 시키면 됩니다. 예: 「이 모듈 어떻게 돌아가는지 그림으로 쉽게 설명해줘」, 「이 저장소 문서 정리해줘」, 「구글 로그인 창에 supabase.co 가 떠」.

## 필요한 것

- Node.js 20 이상 (스킬에 든 검사 스크립트)
- `eli5` 의 휴대폰 폭 검사: [`agent-browser`](https://github.com/vercel-labs/agent-browser) (없으면 그 검사만 실패로 표시합니다)
- `google-oauth-branding` 의 로그인 팝업 확인: 로그인된 브라우저를 다루는 [Aside](https://aside.com) CLI
- `posthog-analytics`: PostHog 계정과 `posthog-cli`
- `quick-share`: Cloudflare Drop(계정 불필요)
- `climanager-*`: [CLI Manager](https://github.com/woorichicken/CLI_manager) 앱(macOS)
- `auth-queue`: 로그인된 브라우저를 다루는 [Aside](https://aside.com) CLI

키·토큰 값은 스킬에 들어 있지 않습니다. 각자 환경변수로 넣습니다.

## 주의

- `google-oauth-branding` 은 Google Cloud Console 설정을, `posthog-analytics` 는 PostHog 프로젝트와 앱 코드를 바꿉니다. 실행 전에 각 `SKILL.md` 를 읽어 보세요.
- `quick-share` 가 만든 주소는 60분 동안 누구나 열 수 있습니다. 비밀이 든 파일은 올리지 마세요.

## 따로 저장소가 있는 스킬

`beastbane` · `kucharski-ux-eye` · `auth-queue` · `climanager-*` 는 개별 저장소가 정본이고, 여기 있는 것은 옮겨 온 사본입니다. 어느 쪽에서 설치해도 됩니다. 이슈와 수정 제안은 개별 저장소에 남겨 주세요.

## 출처 · 보안 제보 · License

보안 문제는 공개 Issue 대신 이 저장소 Security 탭의 「Report a vulnerability」로 알려 주세요.

- `eli5` 는 [Anthropic 커뮤니티 eli5](https://github.com/anthropics/claude-plugins-community/tree/main/eli5)(Apache-2.0, 10줄짜리 지시)에서 아이디어를 얻어 새로 쓴 것입니다. 원문을 복사하지 않았습니다 — [origin.md](skills/eli5/references/origin.md).
- `eli5` 의 아키텍처 그림은 [stack-diagram](https://github.com/caru-ini/stack-diagram)(MIT)이 있으면 그것을 씁니다. 이 저장소에 들어 있지 않습니다.

[MIT](LICENSE)
