# Google Auth Platform 설정

## Branding

- App name: 사용자가 보는 제품명
- App logo: 정사각형 PNG 권장. 투명 여백이 지나치게 크지 않은 canonical 브랜드 자산
- App home: 마케팅 또는 제품 홈
- Privacy policy / Terms: 인증 전에 누구나 읽을 수 있는 HTTPS URL
- Authorized domains: app·home·policy URL의 registrable domain

Google이 도메인 소유권을 요구하면 Search Console domain property를 검증한다. DNS provider에 Google TXT를 추가하고 Search Console에서 확인한 뒤 Branding verification을 다시 요청한다. TXT 값은 Google Console에서 읽은 그대로 쓰며 추측하지 않는다.

## Web client

Authorized JavaScript origins는 origin만 쓴다. path와 trailing slash를 넣지 않는다.

| 환경 | 예시 | 기본 정책 |
|---|---|---|
| production | `https://console.example.com` | 필수 |
| stable alias | `https://example-console.vercel.app` | 실제 QA에 쓰면 추가 |
| arbitrary preview | branch별 `*.vercel.app` | wildcard가 안 되므로 기본 제외 |
| local | `http://localhost:3000`, `http://localhost:3200` | 사용 포트만 추가 |

GIS ID-token popup은 Authorized Redirect URI를 쓰지 않는다. redirect OAuth를 병행하는 동안에만 provider callback과 app callback을 정확히 유지한다.

## 사람이 해야 하는 게이트

- 새 OAuth client 생성·변경의 최종 승인
- Branding publish/verification 제출
- CAPTCHA·2FA·관리자 승인
- 약관/정책 최종 동의

Aside는 폼을 준비하고 결과를 읽되 이 단계는 visible tab에서 사람에게 넘긴다.

## 오탐 방지

- Authorized domain 등록 성공 ≠ popup에 그 domain이 표시됨
- Branding verified ≠ callback이 canonical domain으로 돌아옴
- Google 계정 선택 화면의 앱 이름 정상 ≠ 앱 session 생성 성공
- Vercel deployment READY ≠ canonical domain이 그 deployment를 서빙함
