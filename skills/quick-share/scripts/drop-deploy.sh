#!/bin/bash
# Cloudflare Drop 임시 배포 — 파일/폴더를 공개 URL로 올린다.
#
# 사용:
#   drop-deploy.sh <경로> [--name <이름>] [--title "제목"]
#
# 하는 일:
#   1) 파일 하나면 임시 폴더에 담고, index.html이 없으면 목록 페이지를 만든다
#   2) 인증을 우회해 임시(60분) 계정으로 배포한다
#   3) 전파를 기다렸다가 실제 200이 뜨는지 확인한다
#   4) 공개 URL과 claim URL을 출력한다
set -euo pipefail

TARGET=""
NAME=""
TITLE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --name)  NAME="$2";  shift 2 ;;
    --title) TITLE="$2"; shift 2 ;;
    *)       TARGET="$1"; shift ;;
  esac
done

[ -n "$TARGET" ] || { echo "사용법: drop-deploy.sh <경로> [--name 이름] [--title 제목]" >&2; exit 1; }
[ -e "$TARGET" ] || { echo "경로를 찾을 수 없습니다: $TARGET" >&2; exit 1; }

TARGET="$(cd "$(dirname "$TARGET")" && pwd)/$(basename "$TARGET")"
BASENAME="$(basename "$TARGET")"

# Workers 이름 규칙: 소문자·숫자·하이픈만. 안 주면 대상 이름에서 만든다.
if [ -z "$NAME" ]; then
  NAME="$(echo "$BASENAME" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g; s/--*/-/g; s/^-//; s/-$//')"
  NAME="share-${NAME:-files}"
fi
NAME="${NAME:0:54}"
[ -n "$TITLE" ] || TITLE="$BASENAME"

# ── 배포 디렉토리 준비 ────────────────────────────────────────────────
# 파일 하나면 그대로 올릴 수 없다(정적 사이트라 진입점이 필요). 임시 폴더에 담는다.
if [ -d "$TARGET" ]; then
  DEPLOY_DIR="$TARGET"
  OWNED_TMP=""
else
  DEPLOY_DIR="$(mktemp -d)/payload"
  OWNED_TMP="$DEPLOY_DIR"
  mkdir -p "$DEPLOY_DIR"
  cp "$TARGET" "$DEPLOY_DIR/"
fi

# index.html이 없으면 파일 목록 페이지를 만든다.
# 이미지는 바로 보이게, 나머지는 링크로 — 받는 사람이 뭘 봐야 하는지 알 수 있게.
GENERATED_INDEX=""
if [ ! -f "$DEPLOY_DIR/index.html" ]; then
  GENERATED_INDEX="$DEPLOY_DIR/index.html"
  python3 - "$DEPLOY_DIR" "$TITLE" <<'PY'
import html, os, sys

root, title = sys.argv[1], sys.argv[2]
IMG = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'}
items = []
for dirpath, dirnames, filenames in os.walk(root):
    dirnames[:] = [d for d in dirnames if not d.startswith('.')]
    for name in sorted(filenames):
        if name.startswith('.') or name == 'index.html':
            continue
        rel = os.path.relpath(os.path.join(dirpath, name), root)
        items.append(rel)
items.sort()

cards = []
for rel in items:
    ext = os.path.splitext(rel)[1].lower()
    safe = html.escape(rel)
    if ext in IMG:
        cards.append(
            f'<figure><a href="{safe}" target="_blank">'
            f'<img loading="lazy" src="{safe}" alt="{safe}"></a>'
            f'<figcaption>{safe}</figcaption></figure>'
        )
    else:
        cards.append(f'<figure class="file"><a href="{safe}" target="_blank">{safe}</a></figure>')

body = '\n'.join(cards) or '<p class="empty">파일이 없습니다.</p>'
doc = f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title>
<style>
:root{{color-scheme:light dark;--bg:#fff;--fg:#111;--muted:#666;--line:#e5e5e5;--card:#fafafa}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0a0a0a;--fg:#ededed;--muted:#a1a1a1;--line:#262626;--card:#141414}}}}
*{{box-sizing:border-box}}
body{{margin:0;padding:24px;background:var(--bg);color:var(--fg);
 font:14px/1.6 -apple-system,'Pretendard',system-ui,sans-serif}}
h1{{font-size:18px;margin:0 0 4px;letter-spacing:-.01em}}
.meta{{color:var(--muted);font-size:13px;margin-bottom:20px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}}
figure{{margin:0;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px}}
figure img{{width:100%;height:auto;border-radius:6px;display:block;background:#fff}}
figcaption{{margin-top:8px;font-size:12px;color:var(--muted);word-break:break-all}}
figure.file a{{color:var(--fg);text-decoration:none;word-break:break-all}}
figure.file a:hover{{text-decoration:underline}}
.empty{{color:var(--muted)}}
</style></head><body>
<h1>{html.escape(title)}</h1>
<div class="meta">파일 {len(items)}개 · 임시 공유</div>
<div class="grid">
{body}
</div>
</body></html>"""
with open(os.path.join(root, 'index.html'), 'w') as f:
    f.write(doc)
print(f"  index.html 생성 (파일 {len(items)}개)")
PY
fi

FILE_COUNT=$(find "$DEPLOY_DIR" -type f | wc -l | tr -d ' ')
SIZE=$(du -sh "$DEPLOY_DIR" | cut -f1)
# 변수 뒤에 한글이 바로 붙으면 bash가 그것까지 변수명으로 읽는다. 중괄호로 경계를 준다.
echo "배포 준비: $DEPLOY_DIR (${FILE_COUNT}개 파일, ${SIZE})"

# ── 배포 ──────────────────────────────────────────────────────────────
# wrangler는 저장된 OAuth 토큰을 발견하면 --temporary를 거부한다(임시 계정은 미인증 전용).
# HOME을 빈 디렉토리로 돌려 그 실행에서만 미인증처럼 보이게 한다 — 실제 로그인은 그대로 남는다.
# WRANGLER_HOME은 무시되므로 HOME을 바꾸는 것 말고는 방법이 없다.
# npm 캐시는 원래 위치를 그대로 가리켜 wrangler를 다시 내려받지 않게 한다.
FAKE_HOME="$(mktemp -d)"
LOG="$(mktemp)"
REAL_NPM_CACHE="${HOME}/.npm"
TODAY="$(date +%Y-%m-%d)"

echo "배포 중... (수십 초 걸릴 수 있습니다)"
set +e
HOME="$FAKE_HOME" npm_config_cache="$REAL_NPM_CACHE" \
  npx --yes wrangler@latest deploy "$DEPLOY_DIR" \
  --name "$NAME" --temporary --compatibility-date "$TODAY" > "$LOG" 2>&1
DEPLOY_EXIT=$?
set -e

if [ $DEPLOY_EXIT -ne 0 ]; then
  echo "" >&2
  echo "배포 실패 (exit=$DEPLOY_EXIT):" >&2
  tail -20 "$LOG" >&2
  [ -n "$OWNED_TMP" ] && rm -rf "$(dirname "$OWNED_TMP")"
  exit $DEPLOY_EXIT
fi

URL=$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' "$LOG" | head -1)
CLAIM=$(grep -oE 'https://dash\.cloudflare\.com/claim-preview\?claimToken=[A-Za-z0-9_-]+' "$LOG" | head -1)

if [ -z "$URL" ]; then
  echo "배포는 됐지만 URL을 찾지 못했습니다. 로그:" >&2
  tail -20 "$LOG" >&2
  exit 1
fi

# ── 검증 ──────────────────────────────────────────────────────────────
# 배포 직후에는 전파가 안 끝나 404가 뜬다. 200이 될 때까지 잠시 기다린다.
# 첫 200 이후에도 한동안 간헐적으로 404가 섞인다. 연속 2회 200이어야 안정된 것으로 본다.
echo "전파 확인 중..."
CODE=000
OK_STREAK=0
for i in $(seq 1 20); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$URL/" || echo 000)
  if [ "$CODE" = "200" ]; then
    OK_STREAK=$((OK_STREAK + 1))
    [ $OK_STREAK -ge 2 ] && break
  else
    OK_STREAK=0
  fi
  sleep 3
done

echo ""
echo "────────────────────────────────────────────────"
if [ "$CODE" = "200" ]; then
  echo "✅ 공유 준비 완료"
else
  echo "⚠️  배포는 됐지만 아직 응답이 $CODE 입니다 (전파 지연일 수 있음, 잠시 후 재확인)"
fi
echo ""
echo "   공개 URL : $URL"
echo "   파일     : ${FILE_COUNT}개 ($SIZE)"
echo ""
echo "   ℹ️  배포 직후 1~2분은 간헐적으로 404가 날 수 있습니다(전파 중). 곧 안정됩니다."
echo ""
echo "   ⏱  60분 뒤 사라집니다. 계속 쓰려면 아래 링크로 본인 계정에 귀속:"
echo "   claim   : ${CLAIM:-(로그에서 claim URL을 찾지 못했습니다)}"
echo ""
echo "   ⚠️  링크를 아는 누구나 볼 수 있습니다. claim URL은 공유하지 마세요."
echo "────────────────────────────────────────────────"

[ -n "$GENERATED_INDEX" ] && [ -z "$OWNED_TMP" ] && echo "" && echo "참고: $GENERATED_INDEX 를 만들었습니다. 필요 없으면 지우세요."
[ -n "$OWNED_TMP" ] && rm -rf "$(dirname "$OWNED_TMP")"
rm -rf "$FAKE_HOME"
exit 0
