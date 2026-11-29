#!/usr/bin/env node
/**
 * eli5 HTML 에 **패널별 의견 남기기 + 한 번에 복사**를 주입한다.
 *
 *   node add-feedback.mjs artifacts/eli5-foo.html
 *   node add-feedback.mjs artifacts/*.html          # 여러 개
 *   node add-feedback.mjs --check artifacts/eli5-foo.html   # 주입 여부만 확인
 *
 * 왜 스크립트로 주입하는가:
 * 이 UI 를 설명마다 손으로 써 넣으면 파일마다 조금씩 갈린다. 그러면 복사되는 형식도
 * 갈리고, 받는 쪽(나)이 매번 다르게 읽어야 한다. 한 벌을 넣고 다시 넣어도 같게 만든다.
 *
 * 멱등이다. 이미 주입돼 있으면 **지우고 다시 넣는다** — 그래야 스크립트를 고쳤을 때
 * 옛 버전이 남지 않는다. 사용자가 쓴 의견은 HTML 이 아니라 브라우저 저장소에 있어서
 * 다시 주입해도 사라지지 않는다.
 *
 * standalone 제약을 지킨다: 외부 CDN·폰트 없이 inline CSS/JS 만 넣는다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MARK_START = '<!-- eli5:feedback:start -->';
const MARK_END = '<!-- eli5:feedback:end -->';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const files = args.filter((a) => !a.startsWith('--'));

if (files.length === 0) {
  process.stderr.write('usage: add-feedback.mjs <file.html> [more.html...] [--check]\n');
  process.exit(2);
}

/** 주입할 조각. `__FILE__` 은 파일명으로 치환한다 — 복사된 의견이 어느 문서 것인지 알려면 필요하다. */
function block(fileLabel) {
  return `${MARK_START}
<style>
  .eli5-fb-btn{
    all:unset; cursor:pointer; font:600 11px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;
    color:#2563eb; border:1px solid #2563eb; padding:4px 8px; margin-left:10px; vertical-align:middle;
    background:#fff; white-space:nowrap;
  }
  .eli5-fb-btn:hover{background:#dbeafe}
  .eli5-fb-btn[aria-expanded="true"]{background:#2563eb;color:#fff}
  .eli5-fb-btn.has-note{background:#fef3c7;border-color:#a16207;color:#78350f}
  .eli5-fb-sent{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;
    font-size:11px;font-weight:700;vertical-align:middle;letter-spacing:0;
    background:#ede9fe;border:1px solid #8b5cf6;color:#5b21b6;white-space:nowrap}
  .eli5-fb-box{margin:10px 0 18px;border:1px solid #d1d5db;background:#f8fafc;padding:10px}
  .eli5-fb-box[hidden]{display:none}
  .eli5-fb-box label{display:block;font:600 11px/1.4 -apple-system,sans-serif;color:#4b5563;margin-bottom:6px;letter-spacing:.04em}
  .eli5-fb-box textarea{
    width:100%; min-height:72px; resize:vertical; box-sizing:border-box;
    font:14px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;
    border:1px solid #d1d5db; padding:8px; background:#fff; color:#111827;
  }
  .eli5-fb-box textarea:focus{outline:2px solid #2563eb;outline-offset:-2px}
  .eli5-fb-bar{
    position:fixed; right:16px; bottom:16px; z-index:9999;
    display:flex; gap:8px; align-items:center;
    background:#111827; color:#fff; padding:10px 12px;
    font:13px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;
    box-shadow:0 4px 14px rgba(0,0,0,.25);
  }
  .eli5-fb-bar[hidden]{display:none}
  .eli5-fb-bar button{
    all:unset; cursor:pointer; font:600 12px/1 inherit; padding:6px 10px; border:1px solid #fff;
  }
  .eli5-fb-bar button:hover{background:#fff;color:#111827}
  .eli5-fb-bar .count{font-variant-numeric:tabular-nums}
  @media print{ .eli5-fb-btn,.eli5-fb-box,.eli5-fb-bar{display:none!important} }
  .eli5-fb-bar{max-width:calc(100vw - 32px);flex-wrap:wrap;box-sizing:border-box}
  /* 폰 폭 그림 — 아래 스크립트가 붙이는 클래스. 넓은 화면(>700px)에는 아무것도 안 붙는다.
     ① 작가가 그린 좁은 화면용 SVG(data-eli5-narrow)가 있으면 그걸 보인다.
     ② 없으면 그림은 전체 모양 그대로 두고, 눌러서 읽히는 크기로 크게 본다(전체 화면, 상하좌우로 밀기). */
  svg[data-eli5-narrow]{display:none}
  @media (max-width:700px){
    svg.eli5-has-narrow{display:none!important}
    svg[data-eli5-narrow]{display:block}
  }
  svg.eli5-zoomable{cursor:zoom-in}
  .eli5-zoom-btn{all:unset;cursor:pointer;display:inline-block;margin:2px 0 12px;padding:6px 12px;border:1px solid #2563eb;border-radius:999px;
    font:600 12px/1.2 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;color:#2563eb;background:#fff}
  .eli5-zoom-layer{position:fixed;inset:0;z-index:10000;background:#fff;display:flex;flex-direction:column}
  .eli5-zoom-layer[hidden]{display:none}
  .eli5-zoom-top{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #e5e7eb;
    font:600 13px/1.3 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;color:#111827}
  .eli5-zoom-top span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .eli5-zoom-top button{all:unset;cursor:pointer;padding:6px 12px;border:1px solid #111827;border-radius:6px;font-size:13px}
  .eli5-zoom-body{flex:1 1 auto;overflow:auto;-webkit-overflow-scrolling:touch;padding:16px}
  .eli5-zoom-body svg{display:block;max-width:none!important;height:auto!important;margin:0!important}
  @media print{ .eli5-zoom-btn,.eli5-zoom-layer{display:none!important} }
  /* 폰 폭 표 — 문서 CSS 의 overflow-wrap:anywhere 가 표 칸의 최소 폭을 글자 하나로 만들어, 4칸 표에서 「10」이 1/0 두 줄로,
     not_mentioned 가 not_m/ention/ed 로 끊겼다(2026-11-08 2회차 390 훑기). 좁은 화면에서는 단어 단위로만 끊고,
     그래서 표가 칸보다 넓어지면 그 표만 옆으로 밀게 한다. */
  html.eli5-narrow th,html.eli5-narrow td{overflow-wrap:break-word}
  html.eli5-narrow td code,html.eli5-narrow th code{overflow-wrap:break-word;word-break:normal}
  .eli5-table-scroll.on{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}
  .eli5-table-hint{display:none;font:600 11px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;color:#6b7280;margin:4px 0 0}
  .eli5-table-scroll.on+.eli5-table-hint{display:block}
</style>
<div class="eli5-fb-bar" id="eli5-fb-bar" hidden>
  <span class="count" id="eli5-fb-count">의견 0개</span>
  <button type="button" id="eli5-fb-copy">복사</button>
  <button type="button" id="eli5-fb-save">파일로 저장</button>
  <button type="button" id="eli5-fb-clear">비우기</button>
</div>
<script>
(function(){
  // 폰 폭 SVG 읽힘 보정. inline SVG 는 viewBox 그대로 화면 폭에 맞춰 줄어서, 640 폭 그림이 390 폰에서
  // 글자 6px 이 됐다(2026-11-08 실측 — 가로 넘침은 0 이라 정적 검사로는 안 잡혔다).
  // 1회차는 그림을 펴서 칸 안에서 옆으로 밀게 했다 → 2회차에 다시 봤다. 한 번에 반쪽만 보여 큰 그림이 사라졌다.
  // 세 대안(밀기 · 눌러서 크게 · 좁은 화면용 두 번째 SVG)을 390 으로 비교해 이렇게 정했다:
  //   작가가 data-eli5-narrow SVG 를 그렸으면 그걸 보이고, 없으면 그림 전체는 그대로 두고 「눌러서 크게」 를 붙인다.
  // 넓은 화면(데스크톱)은 건드리지 않는다.
  var MIN_PX = 11;
  var NARROW = '(max-width: 700px)';
  function ownText(el){
    return [].some.call(el.childNodes, function(n){ return n.nodeType === 3 && n.textContent.trim(); });
  }
  function minFontUnits(svg){
    var min = Infinity;
    [].forEach.call(svg.querySelectorAll('text,tspan'), function(t){
      if (!ownText(t)) return;
      var f = parseFloat(getComputedStyle(t).fontSize);
      if (f > 0 && f < min) min = f;
    });
    return min;
  }
  function label(svg){
    var t = svg.querySelector('title');
    return (t && t.textContent.trim()) || svg.getAttribute('aria-label') || '그림';
  }

  var layer = document.createElement('div');
  layer.className = 'eli5-zoom-layer'; layer.hidden = true;
  layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-modal', 'true');
  layer.innerHTML = '<div class="eli5-zoom-top"><span></span><button type="button">닫기</button></div><div class="eli5-zoom-body"></div>';
  document.body.appendChild(layer);
  var layerTitle = layer.querySelector('.eli5-zoom-top span');
  var layerBody = layer.querySelector('.eli5-zoom-body');
  var lastSvg = null;
  function closeZoom(){
    layer.hidden = true; layerBody.innerHTML = ''; document.documentElement.style.overflow = '';
    if (lastSvg) { var b = lastSvg.nextElementSibling; if (b && b.classList.contains('eli5-zoom-btn')) b.focus(); }
  }
  function openZoom(svg){
    var vb = svg.viewBox.baseVal, min = minFontUnits(svg);
    var copy = svg.cloneNode(true);
    copy.classList.remove('eli5-zoomable');
    // 크게 볼 때는 화면 폭을 꽉 채우고, 그래도 글자가 작으면 읽히는 폭까지 편다(상하좌우로 밀어 본다).
    var room = Math.max(200, window.innerWidth - 32);
    var need = isFinite(min) ? Math.ceil(vb.width * MIN_PX / min) + 1 : room;
    copy.style.width = Math.max(room, need) + 'px';
    copy.removeAttribute('data-eli5-zoom');
    // 펴도 화면보다 넓으면 옆으로 밀어야 한다 — 가로로 돌리면 한 번에 보인다는 걸 같이 알려 준다.
    layerTitle.textContent = label(svg) + (need > room ? ' · 폰을 가로로 돌리면 한눈에' : '');
    layerBody.innerHTML = ''; layerBody.appendChild(copy);
    lastSvg = svg; layer.hidden = false; document.documentElement.style.overflow = 'hidden';
    layer.querySelector('button').focus();
  }
  layer.querySelector('button').addEventListener('click', closeZoom);
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !layer.hidden) closeZoom(); });
  window.__eli5Zoom = { open: openZoom, close: closeZoom };   // verify-html.mjs --mobile 이 크게 본 글자를 잴 때 쓴다

  [].forEach.call(document.querySelectorAll('svg[data-eli5-narrow]'), function(n){
    var wide = n.previousElementSibling;
    if (wide && wide.tagName.toLowerCase() === 'svg') wide.classList.add('eli5-has-narrow');
  });

  function fitTables(narrow){
    [].forEach.call(document.querySelectorAll('table'), function(table){
      if (table.closest('.eli5-fb-bar,.eli5-fb-box,.eli5-zoom-layer')) return;
      var wrap = table.parentNode.classList.contains('eli5-table-scroll') ? table.parentNode : null;
      if (wrap) wrap.classList.remove('on');
      if (!narrow) return;
      var room = (wrap || table).parentNode.clientWidth;
      if (!room || table.scrollWidth <= room + 1) return;
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'eli5-table-scroll';
        table.parentNode.insertBefore(wrap, table);
        wrap.appendChild(table);
        var hint = document.createElement('p');
        hint.className = 'eli5-table-hint';
        hint.textContent = '← 표를 옆으로 밀어서 보세요 →';
        wrap.parentNode.insertBefore(hint, wrap.nextSibling);
      }
      wrap.classList.add('on');
    });
  }
  function fit(){
    var narrow = window.matchMedia && window.matchMedia(NARROW).matches;
    document.documentElement.classList.toggle('eli5-narrow', !!narrow);
    fitTables(narrow);
    [].forEach.call(document.querySelectorAll('svg[viewBox]'), function(svg){
      if (svg.closest('.eli5-fb-bar,.eli5-fb-box,.eli5-zoom-layer') || svg.parentNode.closest('svg')) return;
      if (svg.classList.contains('eli5-has-narrow') || svg.hasAttribute('data-eli5-narrow')) return;
      var btn = svg.nextElementSibling && svg.nextElementSibling.classList.contains('eli5-zoom-btn') ? svg.nextElementSibling : null;
      var vb = svg.viewBox && svg.viewBox.baseVal;
      var min = minFontUnits(svg);
      var shown = svg.getBoundingClientRect().width;
      var small = narrow && vb && vb.width && isFinite(min) && shown && shown / vb.width * min < MIN_PX;
      svg.classList.toggle('eli5-zoomable', !!small);
      if (small) svg.setAttribute('data-eli5-zoom', ''); else svg.removeAttribute('data-eli5-zoom');
      if (small && !btn) {
        btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'eli5-zoom-btn';
        btn.textContent = '⤢ 눌러서 크게 보기';
        btn.addEventListener('click', function(){ openZoom(svg); });
        svg.addEventListener('click', function(){ if (svg.classList.contains('eli5-zoomable')) openZoom(svg); });
        svg.parentNode.insertBefore(btn, svg.nextSibling);
      }
      if (btn) btn.hidden = !small;
    });
  }
  var timer = null;
  window.addEventListener('resize', function(){ clearTimeout(timer); timer = setTimeout(fit, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  fit();
})();
(function(){
  // 패널마다 의견 하나. 저장은 브라우저에만 한다 — 파일을 다시 만들어도 의견이 남는다.
  var DOC = ${JSON.stringify(fileLabel)};
  var KEY = 'eli5-feedback:' + DOC;
  var store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }

  // 보낸 이력은 의견 본문과 따로 둔다.
  // 사용자가 다음 회차를 위해 의견을 '비우기' 해도 어디에 코멘트했는지는 남아야 한다.
  var SENT_KEY = 'eli5-feedback-sent:' + DOC;
  var sent = { round: 0, panels: {} };
  try {
    var raw = JSON.parse(localStorage.getItem(SENT_KEY) || 'null');
    if (raw && raw.panels) sent = raw;
  } catch (e) {}
  function saveSent(){ try { localStorage.setItem(SENT_KEY, JSON.stringify(sent)); } catch (e) {} }

  var panels = [].slice.call(document.querySelectorAll('[data-eli5-panel]'));
  if (!panels.length) return;

  var bar = document.getElementById('eli5-fb-bar');
  var countEl = document.getElementById('eli5-fb-count');

  function save(){
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
    render();
  }
  function filled(){
    return panels.map(function(p,i){ return { i:i+1, id:key(p,i), title:titleOf(p,i) }; })
      .filter(function(x){ return (store[x.id]||'').trim() !== ''; });
  }
  function render(){
    var n = filled().length;
    countEl.textContent = '의견 ' + n + '개';
    bar.hidden = n === 0;
    panels.forEach(function(p,i){
      var b = p.querySelector('.eli5-fb-btn');
      if (b) b.classList.toggle('has-note', (store[key(p,i)]||'').trim() !== '');
      var rounds = sent.panels[key(p,i)];
      var badge = p.querySelector('.eli5-fb-sent');
      if (rounds && rounds.length) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'eli5-fb-sent';
          if (b) b.parentNode.insertBefore(badge, b);
        }
        badge.textContent = rounds.map(function(r){ return r + '차'; }).join('·') + ' 의견함';
        badge.title = '이 패널에 의견을 보낸 적이 있습니다';
      } else if (badge) { badge.remove(); }
    });
  }
  function titleOf(p,i){
    // 버튼을 제목 안에 넣기 때문에 textContent 를 그냥 읽으면 '큰 그림의견' 이 된다(실측).
    // 버튼을 붙이기 전에 원문을 따로 저장해 두고 그걸 쓴다.
    var cached = p.getAttribute('data-eli5-title');
    if (cached) return cached;
    var h = p.querySelector('h2,h3');
    var t = h ? (h.textContent||'').replace(/의견$/,'').trim() : '';
    return t || p.getAttribute('data-eli5-panel') || ('패널 ' + (i+1));
  }
  function key(p,i){
    return p.getAttribute('data-eli5-panel') || ('panel-' + (i+1));
  }

  panels.forEach(function(p,i){
    var h = p.querySelector('h2,h3');
    if (!h) return;
    var id = key(p,i);
    // 버튼을 붙이기 전에 제목 원문을 잡아둔다 — 붙인 뒤에는 버튼 글자가 섞인다
    p.setAttribute('data-eli5-title', (h.textContent||'').trim());

    var btn = document.createElement('button');
    btn.type='button'; btn.className='eli5-fb-btn'; btn.textContent='의견';
    btn.setAttribute('aria-expanded','false');
    btn.setAttribute('aria-controls','eli5-fb-'+i);
    h.appendChild(btn);

    var box = document.createElement('div');
    box.className='eli5-fb-box'; box.id='eli5-fb-'+i; box.hidden = true;
    var lab = document.createElement('label');
    lab.setAttribute('for','eli5-fb-ta-'+i);
    lab.textContent = '이 부분에 대한 의견 — 적으면 자동으로 저장됩니다';
    var ta = document.createElement('textarea');
    ta.id='eli5-fb-ta-'+i;
    ta.placeholder='예: 여기 순서가 헷갈립니다 / 이 표현을 이렇게 바꿔주세요';
    ta.value = store[id] || '';
    ta.addEventListener('input', function(){ store[id] = ta.value; save(); });
    box.appendChild(lab); box.appendChild(ta);
    h.parentNode.insertBefore(box, h.nextSibling);

    btn.addEventListener('click', function(){
      var open = box.hidden;
      box.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) ta.focus();
    });
  });

  function buildText(){
    var lines = ['# eli5 의견 — ' + (document.title || DOC), '문서: ' + DOC, ''];
    filled().forEach(function(x){
      lines.push('## [' + x.i + '] ' + x.title);
      lines.push(store[x.id].trim());
      lines.push('');
    });
    return lines.join('\\n');
  }

  // 복사·저장 = 사용자에게 넘긴 시점. 이 회차에 어느 패널을 지적했는지 기록해 둔다.
  function markSent(){
    var items = filled();
    if (!items.length) return;
    sent.round = (sent.round || 0) + 1;
    items.forEach(function(x){
      var arr = sent.panels[x.id] || [];
      if (arr.indexOf(sent.round) === -1) arr.push(sent.round);
      sent.panels[x.id] = arr;
    });
    saveSent();
  }

  // 클립보드가 막힌 브라우저·원격 화면에서도 의견을 넘길 수 있게 파일로도 내보낸다.
  document.getElementById('eli5-fb-save').addEventListener('click', function(){
    var text = buildText();
    markSent();
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    a.download = DOC.replace(/\\.html?$/i, '') + '-feedback.md';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });

  document.getElementById('eli5-fb-copy').addEventListener('click', function(){
    var text = buildText();
    markSent();
    var done = function(){
      var b = document.getElementById('eli5-fb-copy');
      var old = b.textContent; b.textContent = '복사됨';
      setTimeout(function(){ b.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else { fallback(); }
    function fallback(){
      // file:// 등 클립보드 API 가 막힌 곳에서도 복사가 되어야 한다
      var t = document.createElement('textarea');
      t.value = text; t.style.position='fixed'; t.style.opacity='0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); }
      catch(e){ window.prompt('아래 내용을 복사하세요', text); }
      document.body.removeChild(t);
    }
  });

  document.getElementById('eli5-fb-clear').addEventListener('click', function(){
    if (!window.confirm('적어둔 의견을 모두 지웁니다. (어디에 의견했는지 표시는 남습니다)')) return;
    store = {}; save();   // sent 는 일부러 그대로 둔다
    panels.forEach(function(p,i){
      var ta = document.getElementById('eli5-fb-ta-'+i);
      if (ta) ta.value = '';
    });
  });

  render();
})();
</script>
${MARK_END}`;
}

let changed = 0;
let missing = 0;

for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const has = html.includes(MARK_START);

  if (checkOnly) {
    process.stdout.write(`${has ? 'ok  ' : 'MISS'} ${file}\n`);
    if (!has) missing++;
    continue;
  }

  // 패널이 없으면 붙일 자리가 없다 — 조용히 넘기면 "붙었겠지"가 된다
  const panelCount = (html.match(/\bdata-eli5-panel(?:\s|=|>)/gi) ?? []).length;
  if (panelCount === 0) {
    process.stderr.write(`[건너뜀] ${file} — data-eli5-panel 이 없습니다\n`);
    missing++;
    continue;
  }

  // 이미 있으면 걷어내고 새로 넣는다(멱등). 옛 버전이 남으면 형식이 갈린다.
  let base = html;
  if (has) {
    const s = html.indexOf(MARK_START);
    const e = html.indexOf(MARK_END);
    if (e > s) {
      // 블록만 떼면 앞뒤에 빈 줄이 남아 돌릴 때마다 개행이 쌓인다(테스트로 잡았다).
      // 떼어낸 자리를 개행 하나로 정규화해야 재주입 결과가 첫 주입과 같아진다.
      base = html.slice(0, s).replace(/\s+$/, '') + '\n' + html.slice(e + MARK_END.length).replace(/^\s+/, '');
    }
  }

  const label = path.basename(file);
  const inject = `\n${block(label)}\n`;

  let out;
  if (/<\/body>/i.test(base)) {
    out = base.replace(/<\/body>/i, `${inject}</body>`);
  } else {
    // 아티팩트 배포본에는 body 태그가 없다 — 그냥 끝에 붙인다
    out = base.trimEnd() + inject;
  }

  writeFileSync(file, out);
  process.stdout.write(`${has ? '갱신' : '주입'} ${file} (패널 ${panelCount}개)\n`);
  changed++;
}

if (checkOnly) {
  process.stdout.write(`\n주입됨 ${files.length - missing} / 없음 ${missing}\n`);
  process.exit(missing === 0 ? 0 : 1);
}
process.stdout.write(`\n${changed}개 처리${missing ? ` · ${missing}개 건너뜀` : ''}\n`);
process.exit(missing > 0 && changed === 0 ? 1 : 0);
