# ELI5 원형과 이 공용 스킬의 차이

## 원형

- Anthropic 커뮤니티 저장소의 ELI5는 배경지식이 없는 사람에게 큰 그림과 적은 글의 HTML로
  설명하도록 눈높이와 출력 형식을 고정한 짧은 지시다.
- 대표 용도는 모듈 동작, 설계 trade-off, 장애 원인 설명이다.
- 이름과 달리 유아 말투를 강제하는 것이 아니라 처음 보는 사람의 눈높이를 뜻한다.

## 이 공용 스킬에서 추가한 것

- 저장소 주제는 코드·git·테스트를 먼저 읽는 evidence-first 단계
- 확인된 사실·비유·미확인을 분리하는 표시
- inline SVG·접근성·반응형·비밀 제거 계약
- `scripts/verify-html.mjs`를 통한 시각 비중·글자 예산·standalone 여부 자동 검증
- Claude 전용 Artifact가 없어도 모든 하네스에서 열 수 있는 로컬 HTML fallback

따라서 원형의 핵심은 유지하지만, 원형 자체와 동일한 복사본이라고 주장하지 않는다.

## 출처

- 원본 커뮤니티 스킬: https://github.com/anthropics/claude-plugins-community/blob/main/eli5/skills/eli5/SKILL.md
- 한국어 튜토리얼과 해설: https://goddaehee.tistory.com/633
