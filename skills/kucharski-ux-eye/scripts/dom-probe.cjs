/**
 * 렌더된 화면에서 쿠차르스키 렌즈에 필요한 수치를 모은다.
 *
 * 브라우저 안에서 돈다: audit-dom.mjs 가 `page.addScriptTag({ content })` 로 싣고
 * `window.__uxEye.probe()` 를 부른다. agent-browser 만 있으면
 *   agent-browser eval "$(cat dom-probe.cjs); JSON.stringify(window.__uxEye.probe())"
 * 로도 같은 결과를 받는다.
 *
 * 코드 스캔(scan-scale.mjs)이 "적힌 값"을 센다면 여기서는 "그려진 값"을 센다. 클래스를
 * 조립해 만들거나 CSS-in-JS 로 넣은 값은 코드 스캔에 안 잡히고 여기서만 잡힌다.
 *
 * 순수 함수(rowDupes·nearPairs)는 node 에서도 불러 테스트한다(module.exports).
 */
(function () {
  /** 셀 글자 → 비교용 토큰. 숫자가 섞인 2글자 이상만 본다 — "v3", "2026-09-15", "12건". */
  function tokensOf(text) {
    return String(text)
      .split(/[\s·,|/()[\]]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && /\d/.test(t));
  }

  /**
   * 한 줄 안에서 **서로 다른 칸**에 같은 토큰이 나오면 중복 후보다(렌즈 7).
   * 예: [최신 제출본 "v3 · 검토 대기"] 와 [버전 "v3"] → { a:1, b:4, token:"v3" }
   */
  function rowDupes(cells) {
    const seen = new Map();
    const out = [];
    cells.forEach((text, col) => {
      for (const tok of new Set(tokensOf(text))) {
        if (seen.has(tok) && seen.get(tok) !== col) out.push({ a: seen.get(tok), b: col, token: tok });
        else if (!seen.has(tok)) seen.set(tok, col);
      }
    });
    return out;
  }

  function nearPairs(list, maxGap) {
    const gap = maxGap === undefined ? 0.5 : maxGap;
    const s = Array.from(new Set(list)).sort((a, b) => a - b);
    const out = [];
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] <= gap) out.push([s[i - 1], s[i]]);
    return out;
  }

  function parseRgb(c) {
    const m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function luminance(rgb) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  function countInto(map, key) { map.set(key, (map.get(key) || 0) + 1); }
  function mapRows(map, keyName) {
    return Array.from(map, ([k, n]) => ({ [keyName]: k, count: n })).sort((a, b) => b.count - a.count);
  }

  function probe(opts) {
    const o = opts || {};
    const vw = window.innerWidth;
    const vh = o.viewportHeight || window.innerHeight;
    const pageBg = parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    const bodyLum = luminance(pageBg.a === 0 ? { r: 255, g: 255, b: 255 } : pageBg);

    const visible = (el, cs) => {
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const rc = el.getBoundingClientRect();
      return rc.width > 0 && rc.height > 0;
    };
    const skip = (el) => el.closest('script,style,noscript,template,[aria-hidden="true"],[hidden]') !== null
      || (o.ignore && el.closest(o.ignore) !== null);

    const fontSizes = new Map();
    const weights = new Map();
    const families = new Map();
    const textColors = new Map();
    const radii = new Map();
    const paddings = new Map();
    const bgColors = new Map();
    const texts = [];
    const boxes = [];

    for (const el of document.body.querySelectorAll('*')) {
      if (skip(el)) continue;
      const cs = getComputedStyle(el);
      if (!visible(el, cs)) continue;
      const rc = el.getBoundingClientRect();
      const inSvg = el.closest('svg') !== null;

      // 글자를 직접 가진 요소만 글자로 센다(부모까지 세면 같은 글자가 여러 번 잡힌다).
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
      if (own && !inSvg) {
        const size = r2(parseFloat(cs.fontSize));
        const weight = Number(cs.fontWeight) || 400;
        countInto(fontSizes, size);
        countInto(weights, weight);
        countInto(families, cs.fontFamily.split(',')[0].trim().replace(/["']/g, ''));
        countInto(textColors, cs.color);
        texts.push({ text: own.slice(0, 60), size, weight, top: rc.top + window.scrollY, left: rc.left, bottom: rc.bottom + window.scrollY });
      }
      if (inSvg) continue;

      const bg = parseRgb(cs.backgroundColor);
      const hasBg = bg !== null && bg.a > 0.05;
      const hasBorder = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none';
      const radius = parseFloat(cs.borderTopLeftRadius) || 0;
      if (hasBg) countInto(bgColors, cs.backgroundColor);
      if ((hasBg || hasBorder) && radius > 0) countInto(radii, radius >= 999 ? 'full' : r2(radius));
      if (hasBg || hasBorder) {
        for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
          const v = r2(parseFloat(cs['padding' + side]) || 0);
          if (v > 0) countInto(paddings, v);
        }
      }
      // 카드 후보: 선이나 바탕이 있고 모서리가 둥글고 화면의 3% 이상을 차지하는 상자
      const area = rc.width * rc.height;
      if ((hasBg || hasBorder) && radius > 0 && radius < 999 && area >= vw * vh * 0.03) {
        boxes.push({
          el, top: rc.top + window.scrollY, h: rc.height, w: rc.width, area,
          look: [cs.borderTopWidth, cs.borderTopColor, cs.backgroundColor, radius].join('|'),
        });
      }
    }

    // 중첩된 카드는 바깥 것만 남긴다 — 표 안의 칸까지 카드로 세면 "같은 무게" 판정이 흐려진다.
    const cards = boxes.filter((b) => !boxes.some((o2) => o2 !== b && o2.el.contains(b.el)));
    const foldCards = cards.filter((c) => c.top < vh);
    const looks = new Set(foldCards.map((c) => c.look));
    const areas = foldCards.map((c) => c.area);
    const mean = areas.reduce((a, b) => a + b, 0) / (areas.length || 1);
    const cv = areas.length > 1 ? Math.sqrt(areas.reduce((s, a) => s + (a - mean) ** 2, 0) / areas.length) / mean : 0;

    // 본문 크기 = 가장 많이 쓰인 크기. 첫 화면에서 가장 두드러진 글자와 비교해 위계를 잰다.
    const bodySize = mapRows(fontSizes, 'px')[0] ? mapRows(fontSizes, 'px')[0].px : null;
    const fold = texts.filter((t) => t.top < vh);
    const score = (t) => t.size * (t.weight >= 600 ? 1.25 : t.weight >= 500 ? 1.1 : 1);
    const top = [];
    for (const t of fold.slice().sort((a, b) => score(b) - score(a) || a.top - b.top)) {
      if (top.some((x) => x.text === t.text)) continue;
      top.push({ text: t.text, size: t.size, weight: t.weight, top: Math.round(t.top) });
      if (top.length >= 6) break;
    }
    const largest = top[0] ? top[0].size : null;

    // 채워진 버튼 = 바탕이 페이지와 뚜렷이 다른 버튼. 화면당 하나가 보통 "그 동작"이다.
    const filled = [];
    for (const b of document.querySelectorAll('button, a[role="button"], [role="button"], input[type="submit"]')) {
      if (skip(b)) continue;
      const cs = getComputedStyle(b);
      if (!visible(b, cs)) continue;
      const bg = parseRgb(cs.backgroundColor);
      if (!bg || bg.a < 0.5) continue;
      if (Math.abs(luminance(bg) - bodyLum) < 0.35) continue;
      filled.push({ text: (b.innerText || b.value || '').trim().slice(0, 30), bg: cs.backgroundColor });
    }

    // 표: 칸 수·줄 수 + 같은 줄 반복(렌즈 4·7)
    const tables = [];
    for (const t of document.querySelectorAll('table')) {
      if (skip(t)) continue;
      const cs = getComputedStyle(t);
      if (!visible(t, cs)) continue;
      const headRow = t.querySelector('thead tr') || t.querySelector('tr');
      const headers = headRow ? Array.from(headRow.children).map((c) => c.innerText.trim().replace(/\s+/g, ' ')) : [];
      const rows = Array.from(t.querySelectorAll('tbody tr')).filter((tr) => getComputedStyle(tr).display !== 'none');
      const pairCount = new Map();
      for (const tr of rows) {
        const cells = Array.from(tr.children).map((c) => c.innerText || '');
        const seenPairs = new Set();
        for (const d of rowDupes(cells)) {
          const key = d.a + ':' + d.b;
          if (seenPairs.has(key)) continue;
          seenPairs.add(key);
          const cur = pairCount.get(key) || { a: d.a, b: d.b, rows: 0, example: d.token };
          cur.rows++;
          pairCount.set(key, cur);
        }
      }
      tables.push({
        headers,
        columns: headers.length,
        rows: rows.length,
        rowDupes: Array.from(pairCount.values())
          .filter((p) => rows.length > 0 && p.rows / rows.length >= 0.5)
          .map((p) => ({ a: headers[p.a] || '#' + p.a, b: headers[p.b] || '#' + p.b, rows: p.rows, of: rows.length, example: p.example })),
      });
    }

    const fontList = mapRows(fontSizes, 'px').sort((a, b) => a.px - b.px);
    return {
      url: location.pathname + location.search,
      title: document.title,
      viewport: { w: vw, h: vh },
      counts: {
        textElements: texts.length,
        fontSizes: fontSizes.size,
        fontWeights: weights.size,
        families: families.size,
        textColors: textColors.size,
        bgColors: bgColors.size,
        radii: radii.size,
        paddings: paddings.size,
      },
      fontSizes: fontList,
      nearFontPairs: nearPairs(fontList.map((f) => f.px)),
      fontWeights: mapRows(weights, 'weight'),
      families: mapRows(families, 'family'),
      fontsLoaded: document.fonts ? Array.from(new Set(Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))) : [],
      radii: mapRows(radii, 'px'),
      paddings: mapRows(paddings, 'px'),
      aboveFold: { top, bodySize, hierarchyRatio: largest && bodySize ? r2(largest / bodySize) : null },
      cards: {
        inFirstViewport: foldCards.length,
        sameLook: foldCards.length >= 3 && looks.size === 1,
        areaSpread: r2(cv),
        list: foldCards.map((c) => ({ w: Math.round(c.w), h: Math.round(c.h), areaPct: r2((c.area / (vw * vh)) * 100) })),
      },
      filledButtons: filled,
      tables,
    };
  }

  const api = { probe, rowDupes, tokensOf, nearPairs };
  if (typeof window !== 'undefined') window.__uxEye = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
