# 아티팩트로 배포한다 (사용자가 직접 요청했을 때만)

`SKILL.md` 5절이 가리키는 예외 절차다. **기본은 로컬 HTML 이고 이 파일은 읽지 않는다.**
사용자가 "아티팩트로 올려줘" · "링크로 줘" · "팀에 공유할 것" 이라고 **직접 말했을 때만**
여기를 편다. 배포하면 claude.ai 에 페이지가 올라가고 링크가 생긴다 — 밖으로 나가는 동작이다.

standalone 파일을 **그대로 올리면 안 된다.** 호스트가 `<!doctype html>…<head>…<body>` 를
직접 감싸기 때문에 문서가 이중으로 중첩된다. 배포본은 별도 파일로 만든다.

```
artifacts/eli5-<slug>.html            ← standalone (오프라인·저장소용, 그대로 둔다)
artifacts/eli5-<slug>.artifact.html   ← 배포본 (shell 없음)
```

### 배포본 만들기

1. **아티팩트 서버의 `guide`(pages · design 주제)를 먼저 읽는다.** 발행 규칙과 테마 토큰·타이포·팔레트 기준이 거기서 온다
   (옛 `artifact-design` 스킬은 없다 — 2026-12-15 확인).
2. `<!doctype>` · `<html>` · `<head>` · `<body>` 태그를 **전부 뺀다.** `<title>` 과 `<style>` 은
   파일 맨 위에 그대로 남긴다 — `<title>` 이 갤러리·탭에 뜨는 이름이다.
3. `<meta viewport>` 도 뺀다(호스트가 넣는다).
4. **폰트를 쓸 거면 여기서만 외부 링크가 허용된다** — `https://fonts.googleapis.com` 만.
   standalone 은 오프라인 재현성 때문에 계속 금지다. 그래서 두 파일의 CSS 가 갈릴 수 있고,
   갈린다면 배포본에만 `<link>` 한 줄을 더하는 선에서 끝낸다.
5. **`body` 배경을 토큰으로 명시**한다. 투명하면 호스트 테마 바탕이 비쳐 글자가 안 읽힌다.
6. SVG 도해는 색을 하드코딩하는 경우가 많다. 다크 테마에서 깨지므로 **밝은 판(plate) 위에
   올리거나** 토큰으로 색을 뽑는다. 둘 중 하나를 의식적으로 고른다.

### 검증하고 올린다

```bash
node <eli5-skill-dir>/scripts/verify-html.mjs artifacts/eli5-<slug>.artifact.html \
  --artifact --min-svg 3 --max-words 500
```

`--artifact` 는 shell 검사를 반대로 뒤집고(있으면 실패) 허용 호스트만 통과시킨다.
통과하면 Artifact 도구로 올린다 — `file_path` 는 배포본, `favicon` 은 **첫 배포에만**
(재배포에서 바꾸면 사용자가 탭에서 못 찾는다), `description` 한 문장.

같은 설명을 고칠 때는 **같은 `file_path` 로 다시 올린다** — 링크가 유지된다. 새 경로로
올리면 별개 아티팩트가 생긴다.
