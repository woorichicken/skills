---
name: web-favicon
description: "기존 로고로 사이트 아이콘을 만들고 브라우저에서 확인한다. 「파비콘 바꿔줘」「탭에 기본 아이콘이 떠」."
---

# Web Favicon

새 그림보다 승인된 브랜드 자료를 우선한다. Apple 터치·PWA 아이콘과 캐시 문제도 확인한다.

Prefer the highest-authority existing asset: a brand/character manifest or approved small-size fallback, then an app-owned logo or mascot, then other marketing artwork. Read nearby brand guidance before cropping or adding a background. Generate new artwork only when no suitable source exists.

## Generate the core set

Use the bundled script when ImageMagick is available:

```bash
python3 <skill-dir>/scripts/generate_favicons.py \
  --source <approved-logo-or-character> \
  --output-dir <framework-icon-directory> \
  --apple-background '#FFFFFF'
```

It trims empty margins without distorting the artwork, adds bounded padding, and atomically creates:

- `icon.png` — 512×512 transparent primary icon
- `favicon.ico` — 16×16, 32×32, and 48×48 frames
- `apple-icon.png` — 180×180 with an opaque background to avoid a black iOS tile

Use `--force` only when replacing an existing set is part of the request. Pick the Apple background from the brand palette or the source artwork rather than inventing a color.

**Rasterize SVG sources with a real browser, not ImageMagick.** ImageMagick's built-in SVG renderer drew
`url(#gradient)` fills as solid black (2026-09-27: the whole mark came out black on black). Render the
SVG to a 1024px PNG with headless Chromium (Playwright `page.setContent(svg)` + `screenshot({ omitBackground: true })`)
and feed that PNG to the script. Check the 16px result visually — a mark that reads at 64px can turn into a smudge.

## Integrate only what the app uses

- Next.js App Router: put the three files in the root `app/` or `src/app/` directory. Next emits the metadata links automatically.
- Static HTML, Vite, or a framework without icon file conventions: put the files in the public root and add explicit `icon` and `apple-touch-icon` links using the project's existing head/metadata mechanism.
- Monorepos with independently deployed web apps need a set in every user-facing app. Do not assume one app's public directory is shipped with another.
- Add PWA manifest icons only when a manifest already exists or the user explicitly asks for installable-app support. A favicon task alone does not justify introducing PWA behavior.

## Verify the delivered behavior

Run the narrowest relevant type/build check, then verify each deployed app surface—not just the source files:

1. Inspect the rendered document for `rel="icon"` and `rel="apple-touch-icon"` links.
2. Fetch those resolved URLs and require a successful image response with non-empty bytes.
3. Confirm the ICO contains 16, 32, and 48 px frames, the PNG dimensions are correct, and the Apple icon is opaque.
4. Inspect at least the 16 px and 32 px results visually. If identity is lost, use a tighter crop or a brand-approved small-size fallback; never stretch the source.

Browser caches can preserve an old icon after the server is correct. Distinguish a cache symptom from missing metadata by checking the rendered links and HTTP responses first.
