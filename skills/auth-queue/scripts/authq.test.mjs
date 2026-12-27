// authq 시험 — 판정 자료는 11-30 실제 화면에서 읽은 것(가린 꼴)을 그대로 쓴다. 「(합성)」 표시가 붙은 것만 아직 실화면을 못 본 단계다.
// 실행: node --test tools/authq.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect } from './authq-detect.mjs';
import { findTab, markFor, childGoneVerdict } from './authq-watch.mjs';

const TOOLS = fileURLToPath(new URL('.', import.meta.url));

// ---------- 검사기 ----------
test('농기평(모두의 광장) QR 로그인 뒤 화면 — 완료(실화면 11-30 10:27)', () => {
  const snap = { url: 'https://modu.go.kr/front/main/sotong_index.do', body: '소통24 혁신24 25:14연장하기 마이페이지 개인설정 로그아웃 통합검색', vis: { 로그아웃: 1, 로그인: 0, 마이페이지: 1 }, inputs: [] };
  const r = detect(snap, { type: 'qr-kakao' });
  assert.equal(r.verdict, 'verified'); assert.ok(r.done.length >= 3);
});

test('카카오 QR 화면 그대로 — 대기 · 시간 끝이면 만료', () => {
  const base = { url: 'https://accounts.kakao.com/login/?continue=x', body: 'QR코드 로그인 카카오톡 앱 > 더보기 > QR코드 스캔 남은 시간04:57', vis: { 로그아웃: 0, 로그인: 0 }, inputs: [] };
  assert.equal(detect(base, { type: 'qr-kakao' }).verdict, 'waiting');
  assert.equal(detect({ ...base, body: 'QR코드 로그인 남은 시간00:00 QR코드 새로고침' }, { type: 'qr-kakao' }).verdict, 'expired');
});

test('KICJ reCAPTCHA 통과 뒤 SQ1 — 완료 · URLError — 만료(실화면 11-30)', () => {
  const ok = { url: 'https://www.surveys.kr/2026/11/P26110503B/SQ1.asp', body: '33% SQ. 일반 현황 SQ1 귀하의 성별은 어떻게 되십니까? 남자 여자 다음', inputs: [{ n: 'SQ1', t: 'radio' }, { n: 'SQ1', t: 'radio' }] };
  assert.equal(detect(ok, { type: 'recaptcha-start' }).verdict, 'verified');
  const bad = { url: 'https://www.surveys.kr/2026/11/P26110503B/URLError.asp', body: '정상적인 경로로 참여하지 않으셨습니다', inputs: [] };
  assert.equal(detect(bad, { type: 'recaptcha-start' }).verdict, 'expired');
});

test('YBM NICE 보안문자 화면 — 대기(실화면 11-30 10:31)', () => {
  const snap = { url: 'https://nice.checkplus.co.kr/cert/mobileCert/sms/certification', body: '보안문자를 입력해 주세요 이름 생년월일 6자리 주민등록번호 뒤 첫번째 자리 휴대폰번호 새로고침 음성듣기 보안문자', inputs: [{ n: 'userName', filled: true }, { n: 'mobileNo', filled: true }, { n: 'captchaAnswer', filled: false }] };
  assert.equal(detect(snap, { type: 'captcha-next' }).verdict, 'waiting');
});

test('NICE 「다음」 뒤 인증번호 단계 — 완료(합성 · 미검증: 첫 실사례에서 화면을 저장해 이 자료를 바꾼다)', () => {
  const snap = { url: 'https://nice.checkplus.co.kr/cert/mobileCert/sms/confirm', body: '인증번호를 발송했습니다. 문자로 받은 인증번호 6자리를 입력해 주세요 남은 시간 2:58', inputs: [{ n: 'authNum', t: 'text', filled: false }] };
  assert.equal(detect(snap, { type: 'captcha-next', baselinePath: 'nice.checkplus.co.kr/cert/mobileCert/sms/certification' }).verdict, 'verified');
});

test('A09 오탐(11-30 12:24) — 가입 사이트 다음 단계 화면은 「인증번호」 글이 있어도 완료가 아니다 · KMC 오류 화면은 만료', () => {
  const item = { type: 'captcha-next', baselinePath: 'www.kmcert.com/kmcis/web_v5/kmcisSms01.jsp' };
  const dataGo = { url: 'https://auth.data.go.kr/sso/user-certify', body: 'DATA.GO.KR 공공데이터포털 회원가입 4 본인인증 휴대폰 인증번호 받기', inputs: [{ n: 'userNm', t: 'text', filled: true }] };
  assert.equal(detect(dataGo, item).verdict, 'waiting');
  const err = { url: 'https://www.kmcert.com/kmcis/error/kmcisErr_v4.jsp', body: '요청 정보가 유효하지 않습니다.(8)', inputs: [] };
  assert.equal(detect(err, item).verdict, 'expired');
  const otp = { url: 'https://www.kmcert.com/kmcis/web_v5/kmcisSms02.jsp', body: '인증번호 6자리를 입력하세요 남은시간 02:59', inputs: [{ n: 'authNum', t: 'tel', filled: false }] };
  assert.equal(detect(otp, item).verdict, 'verified');
});

test('nhis 동의 쪽으로 돌아감 — 만료 · 첨부 죽음 — 준비 깨짐(11-30 실사고)', () => {
  const item = { type: 'captcha-submit', baselinePath: 'www.nhis-contest2026.co.kr/receive.asp' };
  // 제출형은 「동의 쪽 복귀」 단독을 만료로 단정하지 않는다 — 접수 직후에도 나와 다시 채우면 중복 접수(A11 2건)
  const back = detect({ url: 'https://www.nhis-contest2026.co.kr/receive_agree.asp?tp=contest_1', body: '개인정보 수집 동의', inputs: [] }, item);
  assert.equal(back.verdict, 'suspected'); assert.match(back.reason, /중복 접수/);
  const dead = { url: 'https://www.nhis-contest2026.co.kr/receive.asp', body: '접수하기 보안문자', inputs: [], file: { size: 0, read: 0, ok: false } };
  assert.equal(detect(dead, item).verdict, 'broken');
  const alive = { ...dead, file: { size: 1748415, read: 1748415, ok: true } };
  assert.equal(detect(alive, item).verdict, 'waiting');
});

test('그린대로 「페이지가 존재하지 않습니다」 — 준비 깨짐(실화면 11-30 10:22)', () => {
  const snap = { url: 'https://www.greendaero.go.kr/svc/cmns/signup/front/signupStepNew3.do', body: '프린트 페이지가 존재하지 않습니다. 뒤로가기 홈', inputs: [] };
  assert.equal(detect(snap, { type: 'captcha-next' }).verdict, 'broken');
});

test('국민생각함 로그아웃 상태 — 로그인 단추가 접힌 메뉴에 숨어도 완료가 아니다(실화면 11-30 10:35: 로그인 링크 너비 0)', () => {
  const snap = { url: 'https://www.epeople.go.kr/nep/thk/qstnr/selectQstnrThinkBoxDetailPage.npaid', body: '국민생각함 생각모음 설문 등록', vis: { 로그아웃: 0, 로그인: 0, 마이페이지: 0 }, inputs: [] };
  assert.equal(detect(snap, { type: 'login-pw' }).verdict, 'waiting');
  const loginPage = { url: 'https://www.epeople.go.kr/nep/crtf/userLogn.npaid?returnUrl=/idea/', body: '간편인증 SNS 로그인', vis: { 로그아웃: 0, 로그인: 0 }, inputs: [] };
  assert.equal(detect(loginPage, { type: 'login-pw' }).verdict, 'waiting');
});

test('국민생각함 로그인 상태 — 단추는 숨어도 문서에 로그아웃만 있으면 완료(실측 11-30 10:37 로그인0·로그아웃4 / 로그아웃 상태 로그인2·로그아웃1)', () => {
  const url = 'https://www.epeople.go.kr/nep/thk/qstnr/selectQstnrThinkBoxDetailPage.npaid';
  assert.equal(detect({ url, body: '국민생각함', vis: { 로그아웃: 0, 로그인: 0, 마이페이지: 0 }, dom: { 로그아웃: 4, 로그인: 0 }, inputs: [] }, { type: 'login-pw' }).verdict, 'verified');
  assert.equal(detect({ url, body: '국민생각함', vis: { 로그아웃: 0, 로그인: 0, 마이페이지: 0 }, dom: { 로그아웃: 1, 로그인: 2 }, inputs: [] }, { type: 'login-pw' }).verdict, 'waiting');
});

test('신호 하나만 맞으면 완료가 아니다', () => {
  const snap = { url: 'https://modu.go.kr/x', body: '', vis: { 로그아웃: 0, 로그인: 1 }, inputs: [] }; // 카카오 화면만 벗어남
  assert.equal(detect(snap, { type: 'qr-kakao' }).verdict, 'waiting');
});

test('레인 알림은 에이전트가 있을 때만 친다 — 꺼진 세션의 셸이 글 속 백틱 명령을 실행하지 않게', async () => {
  const { mkdirSync, chmodSync } = await import('node:fs');
  const dir = mkdtempSync(join(tmpdir(), 'authq-tell-')); const bin = join(dir, 'bin'); const log = join(dir, 'calls');
  mkdirSync(bin); writeFileSync(join(bin, 'clim'), `#!/bin/sh\nprintf '%s|' "$@" >> ${log}\n`); chmodSync(join(bin, 'clim'), 0o755);
  const { AUTHQ_SEND_CMD: _drop, ...rest } = process.env;
  spawnSync(process.execPath, ['--input-type=module', '-e', `import { tellLane } from ${JSON.stringify(new URL('./authq-lib.mjs', import.meta.url).href)}; tellLane('lane-1', '[authq] A01 글');`],
    { env: { ...rest, AUTHQ_DRY: '0', AUTHQ_DIR: dir, PATH: `${bin}:/bin:/usr/bin` } });
  assert.equal(readFileSync(log, 'utf8'), 'send|--agent-only|lane-1|[authq] A01 글|');
});

// ---------- 큐 흐름(가짜 Aside · clim 안 부름) ----------
function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'authq-'));
  const env = { ...process.env, AUTHQ_DIR: dir, AUTHQ_DRY: '1', AUTHQ_WHO: 'test' };
  const q = (...a) => spawnSync('node', [join(TOOLS, 'authq.mjs'), ...a], { encoding: 'utf8', env });
  const watch = snaps => { const f = join(dir, 'snaps.json'); writeFileSync(f, JSON.stringify(snaps)); return spawnSync('node', [join(TOOLS, 'authq-watch.mjs'), '--once'], { encoding: 'utf8', env: { ...env, AUTHQ_FAKE_SNAPS: f } }); };
  return { dir, q, watch, json: () => JSON.parse(readFileSync(join(dir, 'queue', 'queue.json'), 'utf8')) };
}

test('넣기 → 준비 끝 → 감시 완료확인 → 레인에 알림 → 받음', () => {
  const s = sandbox();
  assert.match(s.q('add', '--service', '시험 QR', '--type', 'qr-kakao', '--human', 'QR 스캔', '--lane', 'aaaa1111', '--tab', 'ABCDEF12', '--deadline', '2099-01-01 12:00').stdout, /A01 등록/);
  assert.equal(s.json().items[0].state, 'preparing');
  s.q('ready', 'A01');
  // 첫 바퀴: 아직 QR 화면 → 대기 + 사람 알림
  let w = s.watch([{ id: 'A01', targetId: 'ABCDEF1234', url: 'https://accounts.kakao.com/login', title: '카카오', snap: { body: 'QR코드 로그인 남은 시간04:00', vis: { 로그아웃: 0, 로그인: 0 }, inputs: [] } }]);
  assert.match(w.stdout, /DRY inbox: 인증 1건/);
  assert.equal(s.json().items[0].state, 'waiting_human');
  // 둘째 바퀴: 로그인 뒤 화면 → 완료확인 + 레인에 알림, 같은 건 사람 재알림 없음
  w = s.watch([{ id: 'A01', targetId: 'ABCDEF1234', url: 'https://modu.go.kr/main', title: 'x', snap: { body: '25:14연장하기 로그아웃', vis: { 로그아웃: 1, 로그인: 0, 마이페이지: 1 }, inputs: [] } }]);
  assert.match(w.stdout, /DRY send aaaa1111: \[authq\] A01/);
  assert.doesNotMatch(w.stdout, /DRY inbox/);
  assert.equal(s.json().items[0].state, 'verified');
  assert.ok(existsSync(join(s.dir, 'cap', 'A01-done.txt')));
  assert.equal(s.q('status', 'A01').status, 0);
  s.q('ack', 'A01');
  assert.equal(s.json().items[0].state, 'returned');
});

test('문자 인증번호 건은 한 번에 하나만 사람에게 — 앞 건이 끝나야 다음', () => {
  const s = sandbox();
  for (const [svc, dl] of [['KMC', '2099-01-01 12:00'], ['NICE-칼리스', '2099-01-10'], ['nhis', '2099-01-04']]) {
    s.q('add', '--service', svc, '--type', svc === 'nhis' ? 'captcha-submit' : 'captcha-next', '--human', '보안문자', '--lane', 'bbbb2222', '--deadline', dl, ...(svc === 'nhis' ? [] : ['--otp', '--no-parent-check']), '--ready');
  }
  const waitingSnap = id => ({ id, targetId: 'X' + id, url: 'https://nice.checkplus.co.kr/a', snap: { body: '보안문자를 입력해 주세요', inputs: [{ n: 'captchaAnswer' }] } });
  s.watch([waitingSnap('A01'), waitingSnap('A02'), { id: 'A03', targetId: 'XA03', url: 'https://www.nhis-contest2026.co.kr/receive.asp', snap: { body: '접수하기', inputs: [] } }]);
  const html = readFileSync(join(s.dir, 'queue', 'queue.html'), 'utf8');
  const nowPart = html.split('<h2>다음')[0];
  assert.match(nowPart, /A01 · KMC/); assert.match(nowPart, /A03 · nhis/);
  assert.doesNotMatch(nowPart, /A02 · NICE-칼리스/); // 문자 건 둘째는 「다음」 칸
  assert.match(html, /<h2>다음[\s\S]*A02 · NICE-칼리스/);
});

test('잠금을 못 얻으면 「못 봄」을 큐에 적는다(조용함과 구분)', () => {
  const s = sandbox();
  s.q('add', '--service', 'x', '--type', 'login-pw', '--human', '로그인', '--lane', 'cccc3333', '--ready');
  // 가짜 읽기 없이 잠금 도구 대신 존재하지 않는 경로를 쓰면 읽기 실패로 떨어진다
  // 잠금 도구도 aside 도 없는 환경 — 실제 Aside 를 건드리지 않고 「읽기 실패」가 큐에 적히는지만 본다
  const env = { ...process.env, AUTHQ_DIR: s.dir, AUTHQ_DRY: '1', AUTHQ_ASIDE_LOCK: '/nonexistent/aside-lock.mjs', PATH: '/nonexistent' };
  spawnSync(process.execPath, [join(TOOLS, 'authq-watch.mjs'), '--once'], { encoding: 'utf8', env });
  const meta = s.json().meta;
  assert.ok(meta.lastReadFail && meta.lastReadFail.length > 0);
  assert.match(readFileSync(join(s.dir, 'QUEUE.md'), 'utf8'), /⚠/);
});

test('보안문자 칸에 사람이 넣기만 하는 경우 — 두 바퀴 연속 채워져야 완료(값은 안 읽음)', () => {
  const snap = { url: 'https://www.greendaero.go.kr/signup', body: '보안문자 입력', inputs: [{ n: 'captchaAnswer', filled: true }] };
  assert.equal(detect(snap, { type: 'captcha-fill' }).verdict, 'waiting');               // 첫 바퀴 — 타자 중일 수 있음
  assert.equal(detect(snap, { type: 'captcha-fill', prevCaptchaFilled: true }).verdict, 'verified');
  assert.equal(detect({ ...snap, inputs: [{ n: 'captchaAnswer', filled: false }] }, { type: 'captcha-fill', prevCaptchaFilled: true }).verdict, 'waiting');
});

test('인증 뒤 세션이 끝나면 reopen — 같은 줄이 다시 사람대기로, 횟수가 남는다', () => {
  const s = sandbox();
  s.q('add', '--service', '시험', '--type', 'login-pw', '--human', '로그인', '--lane', 'dddd4444', '--tab', 'T1', '--ready');
  s.q('set', 'A01', '--state', 'verified'); s.q('ack', 'A01');
  assert.match(s.q('reopen', 'A01', '--ready').stdout, /다시 넣음\(사람대기\)/);
  const it = s.json().items[0];
  assert.equal(it.state, 'waiting_human'); assert.equal(it.reopenCount, 1); assert.equal(s.json().items.length, 1);
  assert.ok(it.history.some(h => /세션 끝남/.test(h.note)));
});

test('captcha-fill 은 꺼 둠 — add 가 거부한다(운영자 11-30: 보안문자 뒤 누르기도 사람)', () => {
  const s = sandbox();
  const r = s.q('add', '--service', 'x', '--type', 'captcha-fill', '--human', '보안문자', '--lane', 'eeee5555');
  assert.equal(r.status, 64); assert.match(r.stderr, /꺼 둠/);
});

test('탭은 targetId 로만 잇는다 — 같은 사이트의 다른 탭으로 대신하지 않는다(11-30 nhis 61F73986)', () => {
  const tabs = [{ targetId: '61F73986AAAA', url: 'https://www.nhis-contest2026.co.kr/receive_agree.asp?tp=contest_1' }];
  assert.equal(findTab(tabs, { targetId: 'C2FB8382E05A', urlPrefix: 'https://www.nhis-contest2026.co.kr/' }), null);
  assert.equal(findTab([...tabs, { targetId: 'C2FB8382E05A29EE', url: 'x' }], { targetId: 'C2FB8382E05A' }).targetId, 'C2FB8382E05A29EE');
  assert.equal(findTab(tabs, { targetId: '' }), null);
});

test('완료 신호 1개 뒤 탭이 닫히면 만료가 아니라 완료의심 — 레인에 확인을 묻는다(11-30 nhis 실사고)', () => {
  const s = sandbox();
  s.q('add', '--service', 'nhis', '--type', 'captcha-submit', '--human', '보안문자 → 접수', '--lane', 'ffff6666', '--tab', 'C2FB8382E05A', '--no-refresh', '--ready');
  // 1바퀴: 접수 화면(기준 주소)
  s.watch([{ id: 'A01', targetId: 'C2FB8382E05A29EE', url: 'https://www.nhis-contest2026.co.kr/receive.asp', snap: { body: '접수하기 보안문자', inputs: [], file: { size: 10, read: 10, ok: true } } }]);
  // 2바퀴: 사람이 접수 → 확인 쪽 주소(완료 신호 1개 · 문구는 못 맞춤)
  s.watch([{ id: 'A01', targetId: 'C2FB8382E05A29EE', url: 'https://www.nhis-contest2026.co.kr/confirm.asp?bbs_tp=0', snap: { body: '접수 확인', inputs: [] } }]);
  assert.equal(s.json().items[0].state, 'waiting_human');
  // 3바퀴: 탭이 닫힘
  const w = s.watch([{ id: 'A01', gone: true }]);
  const it = s.json().items[0];
  assert.equal(it.state, 'suspected');
  assert.match(w.stdout, /DRY send ffff6666: \[authq\] A01 nhis 완료 의심/);
  assert.doesNotMatch(w.stdout, /만료|다시 준비/);
  assert.equal(s.q('status', 'A01').status, 6);
});

test('PASS 유형은 시간제(live) — 창을 미리 열지 않고, 사람이 go 하면 wait 종료 7 · 레인에 알림', () => {
  const s = sandbox();
  s.q('add', '--service', 'PASS 건', '--type', 'pass-nice', '--parent', 'PARENT1234', '--human', 'PASS 인증', '--lane', 'gggg7777', '--tab', 'T9', '--ready'); // --ready 를 줘도 live 면 준비중
  let it = s.json().items[0]; assert.equal(it.live, true); assert.equal(it.state, 'preparing');
  assert.equal(s.q('status', 'A01').status, 1);
  const g = s.q('go', 'A01');
  assert.match(g.stdout, /DRY send gggg7777: \[authq\] A01 사람이 지금 한다고 함/);
  assert.ok(s.json().items[0].goAt);
  assert.equal(spawnSync('node', [join(TOOLS, 'authq.mjs'), 'wait', 'A01', '--timeout', '3'], { encoding: 'utf8', env: { ...process.env, AUTHQ_DIR: s.dir, AUTHQ_DRY: '1' } }).status, 7);
  s.q('ready', 'A01'); assert.equal(s.json().items[0].state, 'waiting_human'); // 레인이 창을 연 뒤 ready → 이제 사람 할 것
});

test('시간제 줄은 사람 화면 「지금 할 것」이 아니라 별도 구역(authq go 안내)에 뜬다', () => {
  const s = sandbox();
  s.q('add', '--service', 'PASS 건', '--type', 'pass-nice', '--no-parent-check', '--human', 'PASS 인증', '--lane', 'gggg7777', '--deadline', '2099-01-01');
  const html = readFileSync(join(s.dir, 'queue', 'queue.html'), 'utf8');
  assert.match(html, /시간제 인증/); assert.match(html, /authq go A01/);
  assert.match(html.split('<h2>시간제')[0], /지금 할 것 0건/);
});

test('의견 남기기 — 줄 단위로 추가만, 새 의견은 한 번만 보이고 감시기가 설정된 세션에 묶어 전달', () => {
  const s = sandbox();
  s.q('feedback', '판정이', '너무', '늦음', '--id', 'A09'); s.q('feedback', '알림 좋음');
  assert.equal(readFileSync(join(s.dir, 'feedback.jsonl'), 'utf8').trim().split('\n').length, 2);
  s.q('config', 'feedback-to', 'hhhh8888');
  const w = s.watch([]); // 읽을 탭이 없어도 의견 전달은 돈다
  assert.match(w.stdout, /DRY send hhhh8888: \[authq 피드백\] 새 의견 2건/); assert.match(w.stdout, /\(CLI test\) \[A09\] 판정이 너무 늦음/); assert.doesNotMatch(w.stdout, /사람이 .*남김/);
  assert.equal(s.watch([]).stdout.includes('새 의견'), false);                 // 두 번째엔 안 보냄
  assert.match(s.q('feedback', '--peek').stdout, /새 의견 없음/);
  assert.equal(s.q('feedback', '   ').status, 0);                              // 빈 글은 남기지 않고 목록만
});

test('끝내기는 바로 끝 — 코멘트 없이도 · 레인에 알림 · wait 종료 8 · 코멘트는 건마다 따로이고 의견(feedback)에 안 섞인다', () => {
  const s = sandbox();
  s.q('add', '--service', '국민연금', '--type', 'pass-nice', '--no-parent-check', '--human', 'PASS', '--lane', 'iiii9999', '--tab', 'T7');
  s.q('add', '--service', '다른 건', '--type', 'login-pw', '--human', '로그인', '--lane', 'iiii9999', '--ready');
  // 코멘트는 끝내지 않는다 · 의견과 별개
  assert.match(s.q('comment', 'A01', '이미', '한', '것', '같음').stdout, /코멘트 저장/);
  assert.equal(s.json().items[0].state, 'preparing'); assert.equal(s.json().items[0].humanComment, '이미 한 것 같음');
  assert.equal(existsSync(join(s.dir, 'feedback.jsonl')), false);
  // 끝내기 — 코멘트 없이 바로
  const f = s.q('finish', 'A01');
  assert.equal(f.status, 0); assert.match(f.stdout, /DRY send iiii9999: \[authq\] A01 .*사람이 끝냄 — 「이미 한 것 같음」/);
  const it = s.json().items[0]; assert.equal(it.state, 'returned'); assert.equal(it.finishedBy, 'human');
  assert.equal(spawnSync('node', [join(TOOLS, 'authq.mjs'), 'wait', 'A01', '--timeout', '3'], { encoding: 'utf8', env: { ...process.env, AUTHQ_DIR: s.dir, AUTHQ_DRY: '1' } }).status, 8);
  assert.equal(s.q('status', 'A01').status, 8);
  assert.equal(existsSync(join(s.dir, 'feedback.jsonl')), false);                     // 끝내기·코멘트는 의견으로 새지 않는다
  assert.match(readFileSync(join(s.dir, 'queue', 'queue.html'), 'utf8'), /사람 코멘트: 이미 한 것 같음/);
  // 코멘트 없이 끝낸 다른 건
  s.q('finish', 'A02'); assert.equal(s.json().items[1].finishedBy, 'human'); assert.equal(s.json().items[1].humanComment || '', '');
  assert.equal(s.q('comment', 'A01', '').status, 0);                                   // 빈 글은 코멘트를 지운다
});

test('읽을 탭이 없어도 감시는 살아 있다고 남긴다 — 마지막 읽기 시각이 멈춰 보이지 않게', () => {
  const s = sandbox();
  s.q('add', '--service', '시간제', '--type', 'pass-nice', '--no-parent-check', '--human', 'PASS', '--lane', 'jjjj0000');     // live → 준비중 → 읽을 탭 없음
  s.watch([]);
  const m = s.json().meta; assert.equal(m.idle, true); assert.ok(m.lastRead);
  assert.match(readFileSync(join(s.dir, 'QUEUE.md'), 'utf8'), /읽을 탭 없음/);
});

test('사람 화면에 전체 표 — 열린 것 먼저, 끝난 줄은 흐리게, 글은 이스케이프', () => {
  const s = sandbox();
  s.q('add', '--service', '<b>위험</b> 서비스', '--type', 'login-pw', '--human', '로그인', '--lane', 'kkkk1111', '--ready');
  s.q('add', '--service', '끝날 것', '--type', 'login-pw', '--human', '로그인', '--lane', 'kkkk1111', '--ready'); s.q('finish', 'A02');
  const html = readFileSync(join(s.dir, 'queue', 'queue.html'), 'utf8');
  assert.match(html, /<summary>전체 표/);
  assert.ok(html.indexOf('A01</td>') < html.indexOf('A02</td>'));                       // 사람대기가 끝난 것보다 앞
  assert.match(html, /<tr class="dim"><td>A02/); assert.doesNotMatch(html, /<b>위험<\/b> 서비스/);
});

test('ready·reopen 이 옛 「지금」(goAt)을 지운다 — 다시 준비중이 된 뒤 wait 가 옛 신호로 바로 7 을 내지 않는다(11-30 A15)', () => {
  const s = sandbox();
  s.q('add', '--service', 'PASS 건', '--type', 'pass-nice', '--parent', 'PARENT1234', '--human', 'PASS', '--lane', 'llll2222', '--tab', 'T5');
  s.q('go', 'A01'); assert.ok(s.json().items[0].goAt);
  s.q('ready', 'A01'); assert.equal(s.json().items[0].goAt, undefined);              // ready 가 신호를 썼다
  s.q('go', 'A01'); s.q('reopen', 'A01');                                             // 다시 준비중 — 옛 신호는 남기지 않는다
  const it = s.json().items[0]; assert.equal(it.state, 'preparing'); assert.equal(it.goAt, undefined);
  const w = spawnSync('node', [join(TOOLS, 'authq.mjs'), 'wait', 'A01', '--timeout', '2'], { encoding: 'utf8', env: { ...process.env, AUTHQ_DIR: s.dir, AUTHQ_DRY: '1' } });
  assert.equal(w.status, 5);                                                          // 시간 초과(새 「지금」을 기다리는 중) — 7 이 아니다
});

test('🔐 표시는 큐 id 로 시작하고, 끝난 건은 표시를 뗀다 · 탭 id 없이 ready 하면 경고(11-30 A18 어느 탭인지 못 찾았다)', () => {
  assert.equal(markFor({ id: 'A18', service: '그린대로 가입', mark: '그린대로 NICE 인증 마감 12-18', state: 'waiting_human' }), 'A18 그린대로 NICE 인증 마감 12-18');
  assert.equal(markFor({ id: 'A18', service: 'x', mark: 'A18 이미 붙음', state: 'waiting_human' }), 'A18 이미 붙음');      // 두 번 붙지 않는다
  for (const st of ['verified', 'returned', 'abandoned']) assert.equal(markFor({ id: 'A18', service: 'x', state: st }), '--clear');
  const s = sandbox();
  s.q('add', '--service', '탭 없는 건', '--type', 'login-pw', '--human', '로그인', '--lane', 'mmmm3333');
  assert.match(s.q('ready', 'A01').stderr, /탭 id 가 없다/);
  s.q('add', '--service', '탭 있는 건', '--type', 'login-pw', '--human', '로그인', '--lane', 'mmmm3333', '--tab', 'TABID12345');
  assert.equal(s.q('ready', 'A02').stderr, '');
});

test('끝난 건의 🔐 표시를 감시기가 한 번 뗀다 — 읽기 결과가 와야 뗀 것으로 적는다', () => {
  const s = sandbox();
  s.q('add', '--service', '끝난 건', '--type', 'login-pw', '--human', '로그인', '--lane', 'nnnn4444', '--tab', 'TABID12345', '--ready');
  s.q('finish', 'A01');
  assert.equal(s.json().items[0].markCleared, undefined);
  s.watch([{ id: 'A01', targetId: 'TABID12345XXXX', url: 'https://example.com/', title: '🔐 A01 끝난 건 · 원래 제목', snap: { body: '', inputs: [] } }]);
  assert.equal(s.json().items[0].markCleared, true);
});

// ---- NICE·KMC 인증 창은 성공하면 스스로 닫힌다 — 부모(사이트) 탭이 넘어갔는지로 판정(11-30 칼리스 오탐 3호)
const withParent = (s, extra = []) => {
  s.q('add', '--service', '칼리스 접수', '--type', 'pass-nice', '--human', '본인인증', '--lane', 'pppp5555', '--tab', 'CHILDTAB1234', '--parent', 'PARENTTAB123', '--no-live', '--ready', ...extra);
  const child = (url = 'https://nice.checkplus.co.kr/cert/mobileCert/sms/certification') => ({ id: 'A01', targetId: 'CHILDTAB1234XX', url, title: '', snap: { body: '보안문자를 입력해 주세요', inputs: [{ n: 'captchaAnswer', t: 'text', filled: false }] } });
  const parent = (url, title = '신청') => ({ id: 'A01#parent', targetId: 'PARENTTAB123XX', url, title, snap: { title, body: '신청 화면', inputs: [] } });
  return { child, parent };
};

test('인증 창이 닫히고 부모 화면이 다음 단계로 갔다 → 완료확인(탭 없음을 준비 깨짐으로 읽지 않는다)', () => {
  const s = sandbox(); const { child, parent } = withParent(s);
  s.watch([child(), parent('https://www.kalis.example/apply/step1')]);                       // 창이 떠 있는 동안 부모의 기준 주소를 잡는다
  assert.equal(s.json().items[0].parent.baselinePath, 'www.kalis.example/apply/step1');
  const w = s.watch([{ id: 'A01', gone: true }, parent('https://www.kalis.example/apply/step2')]);
  const it = s.json().items[0];
  assert.equal(it.state, 'verified'); assert.deepEqual(it.signals.done, ['인증 창 닫힘', '부모 화면이 다음 단계로 넘어감']);
  assert.match(w.stdout, /DRY send pppp5555: \[authq\] A01 .*인증 확인/); assert.doesNotMatch(w.stdout, /준비 깨짐/);
});

test('인증 창이 닫혔는데 부모 화면은 그대로 → 만료(레인이 다시 준비)', () => {
  const s = sandbox(); const { child, parent } = withParent(s);
  s.watch([child(), parent('https://www.kalis.example/apply/step1')]);
  const w = s.watch([{ id: 'A01', gone: true }, parent('https://www.kalis.example/apply/step1')]);
  assert.equal(s.json().items[0].state, 'expired'); assert.match(w.stdout, /만료/);
});

test('인증 창이 닫혔고 부모를 못 읽거나 기준이 없다 → 완료의심(종료 6 · 레인 확인) — 만료·준비 깨짐으로 단정하지 않는다', () => {
  const s = sandbox(); const { child, parent } = withParent(s);
  s.watch([child(), parent('https://www.kalis.example/apply/step1')]);
  const w = s.watch([{ id: 'A01', gone: true }, { id: 'A01#parent', gone: true }]);          // 부모도 못 읽음
  assert.equal(s.json().items[0].state, 'suspected'); assert.match(w.stdout, /완료 의심 — 인증 창이 닫혔는데 부모 탭을 읽지 못함/); assert.equal(s.q('status', 'A01').status, 6);
  // 부모를 등록하지 않은 줄도 같다 — 창이 스스로 닫히는 유형이라 「준비 깨짐」이 아니라 「완료의심」
  const s2 = sandbox(); s2.q('add', '--service', '부모 없음', '--type', 'pass-nice', '--no-parent-check', '--human', '본인인증', '--lane', 'pppp5555', '--tab', 'CHILDTAB1234', '--no-live', '--ready');
  const w2 = s2.watch([{ id: 'A01', gone: true }]);
  assert.equal(s2.json().items[0].state, 'suspected'); assert.match(w2.stdout, /부모 탭이 등록되지 않음/);
});

test('부모 판정 함수 — 주소가 바뀌면 완료확인 · 제목만 바뀌면 의심 · 그대로면 만료', () => {
  const it = { parent: { targetId: 'P1234567', baselinePath: 'a.example/step1', baselineTitle: '신청' } };
  const row = (url, title) => ({ url, snap: { title } });
  assert.equal(childGoneVerdict(it, row('https://a.example/step2', '신청')).verdict, 'verified');
  assert.equal(childGoneVerdict(it, row('https://a.example/step1', '완료')).verdict, 'suspected');
  assert.equal(childGoneVerdict(it, row('https://a.example/step1', '신청')).verdict, 'expired');
  assert.equal(childGoneVerdict({ parent: { targetId: 'P1234567' } }, row('https://a.example/step1', '신청')).verdict, 'suspected'); // 기준 없음
});

test('pass-nice·captcha-next 는 --parent 없으면 등록 거부(사람 확정 12-01) — 다른 유형은 그대로', () => {
  const s = sandbox();
  for (const type of ['pass-nice', 'captcha-next']) { const r = s.q('add', '--service', 'x', '--type', type, '--human', 'h', '--lane', 'qqqq6666', '--tab', 'TABID12345'); assert.equal(r.status, 64); assert.match(r.stderr, /--parent/); }
  assert.equal(existsSync(join(s.dir, 'queue', 'queue.json')), false);                                                              // 거부된 줄은 큐 파일도 만들지 않는다
  assert.equal(s.q('add', '--service', 'x', '--type', 'pass-nice', '--human', 'h', '--lane', 'qqqq6666', '--parent', 'PARENT1234').status, 0);
  assert.equal(s.q('add', '--service', 'y', '--type', 'login-pw', '--human', 'h', '--lane', 'qqqq6666').status, 0);                 // 창이 따로 안 뜨는 유형은 필요 없다
  assert.equal(s.q('ready', 'A01').status, 0);                                                                                       // 부모가 있으니 ready 통과
  s.q('add', '--service', 'z', '--type', 'pass-nice', '--human', 'h', '--lane', 'qqqq6666', '--no-parent-check');
  const r2 = s.q('ready', 'A03'); assert.equal(r2.status, 64); assert.match(r2.stderr, /부모 사이트 탭 id/);                         // 우회로 넣은 줄도 ready 에서 막힌다
});

test('완료 신호와 만료 신호가 같이 뜨면 만료를 버리고 완료의심 — 센 신호만 센다(A11 nhis · A21)', () => {
  // 센 완료 신호(접수 완료 문구) + 만료 신호(동의 쪽 복귀) → 의심
  const nhis = { url: 'https://www.nhis-contest2026.co.kr/receive_agree.asp', body: '접수가 완료되었습니다', inputs: [] };
  const r = detect(nhis, { type: 'captcha-submit', baselinePath: 'www.nhis-contest2026.co.kr/receive.asp' });
  assert.equal(r.verdict, 'suspected'); assert.match(r.reason, /완료 신호.*만료 신호/);
  // 약한 완료 신호(로그인 단추 숨음)만 있는 QR 시간 끝 화면은 그대로 만료
  const qr = { url: 'https://accounts.kakao.com/qr_login/', body: 'QR코드 로그인 남은 시간00:00', vis: { 로그아웃: 0, 로그인: 0 }, inputs: [] };
  assert.equal(detect(qr, { type: 'qr-kakao' }).verdict, 'expired');
  // 센 신호(로그아웃 보임) + 만료 문구 → 의심
  const mix = { url: 'https://modu.go.kr/main', body: '세션이 만료됐습니다 다시 로그인', vis: { 로그아웃: 1, 로그인: 0 }, inputs: [] };
  assert.equal(detect(mix, { type: 'login-pw' }).verdict, 'suspected');
});

test('레인 넘기기 — set --lane 은 상태를 그대로 두고 레인만 바꾼다 · 기록에 남는다 · --tell 은 새 레인에 알림 · 완료 알림도 새 레인으로', () => {
  const s = sandbox();
  s.q('add', '--service', '시험', '--type', 'qr-kakao', '--human', 'QR', '--lane', 'aaaa1111', '--tab', 'T1', '--ready');
  const r = s.q('set', 'A01', '--lane', 'bbbb2222', '--tell');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /A01 레인 aaaa1111 → bbbb2222/);
  assert.match(r.stdout, /DRY send bbbb2222: \[authq\] A01 를 이 세션이 이어받음/);
  const it = s.json().items[0];
  assert.equal(it.lane, 'bbbb2222'); assert.equal(it.state, 'waiting_human');
  assert.ok(it.history.some(h => h.note === '레인 바꿈 aaaa1111 → bbbb2222'));
  // --tell 없이 · 같은 레인이면 아무 일 없음 · 상태와 같이
  assert.doesNotMatch(s.q('set', 'A01', '--lane', 'bbbb2222').stdout, /DRY send/);
  assert.match(s.q('set', 'A01', '--lane', 'cccc3333', '--state', 'expired').stdout, /레인 bbbb2222 → cccc3333[\s\S]*A01 → /);
  assert.equal(s.json().items[0].state, 'expired');
  // 잘못된 입력
  assert.notEqual(s.q('set', 'A01').status, 0);
  assert.notEqual(s.q('set', 'A01', '--lane', 'a b').status, 0);
  assert.notEqual(s.q('set', 'A01', '--lane').status, 0);
  // 옛 꼴(--state 만)은 그대로
  assert.match(s.q('set', 'A01', '--state', 'waiting_human').stdout, /^A01 → /m);
  assert.equal(s.json().items[0].lane, 'cccc3333');
  // 감시가 완료를 보면 새 레인(cccc3333)에 알린다 — 옛 레인에는 안 감
  const s2 = sandbox();
  s2.q('add', '--service', '시험 QR', '--type', 'qr-kakao', '--human', 'QR', '--lane', 'aaaa1111', '--tab', 'ABCDEF12', '--deadline', '2099-01-01 12:00', '--ready');
  s2.q('set', 'A01', '--lane', 'dddd4444');
  const w = s2.watch([{ id: 'A01', targetId: 'ABCDEF1234', url: 'https://modu.go.kr/main', title: 'x', snap: { body: '25:14연장하기 로그아웃', vis: { 로그아웃: 1, 로그인: 0, 마이페이지: 1 }, inputs: [] } }]);
  assert.match(w.stdout, /DRY send dddd4444: \[authq\] A01/);
  assert.doesNotMatch(w.stdout, /DRY send aaaa1111/);
});

// ---------- clim 의 종료 코드 — 「안 들어감」 · 「모름」 · 「들어감」을 가른다 ----------
// 글은 clim 이 실제로 쓰는 문장이다. 3 · 4 · 14 는 글을 넣기 전 거절과 넣은 뒤 판정이 같은 코드를 쓴다.
function climSandbox() {
  const s = sandbox(), clim = join(s.dir, 'clim-stub.mjs'), reply = join(s.dir, 'reply.json'), calls = join(s.dir, 'calls.jsonl');
  writeFileSync(clim, `import { readFileSync, appendFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2), r = JSON.parse(readFileSync(${JSON.stringify(reply)}, 'utf8'));
if (r.meanwhile && !process.env.NESTED) for (const a of r.meanwhile) spawnSync('node', a, { env: { ...process.env, NESTED: '1' } });
const [code, err] = process.env.NESTED ? [0, ''] : (args.includes('--session') && r.withSession) || r[args[0]] || [0, ''];
appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args, code }) + '\\n');
if (err) process.stderr.write(err + '\\n');
process.exit(code);`);
  const env = { ...process.env, AUTHQ_DIR: s.dir, AUTHQ_DRY: '', AUTHQ_FAKE_SNAPS: join(s.dir, 'snaps.json'), AUTHQ_SEND_CMD: `node ${clim} send`, AUTHQ_INBOX_CMD: `node ${clim} inbox login` };
  const cli = (replies, ...a) => { writeFileSync(reply, JSON.stringify(replies)); return spawnSync('node', [join(TOOLS, 'authq.mjs'), ...a], { encoding: 'utf8', env }); };
  const watch = (replies, { times = 1, snaps = [], ...more } = {}) => {
    writeFileSync(reply, JSON.stringify(replies)); writeFileSync(env.AUTHQ_FAKE_SNAPS, JSON.stringify(snaps));
    const r = spawnSync('node', ['--input-type=module', '-e', `const { cycle } = await import(${JSON.stringify(join(TOOLS, 'authq-watch.mjs'))}); for (let i = 0; i < ${times}; i++) cycle(new Date(2026, 11, 23, 12));`], { encoding: 'utf8', env: { ...env, ...more } });
    assert.equal(r.status, 0, r.stderr);
  };
  const read = f => existsSync(f) ? readFileSync(f, 'utf8') : '';
  return { ...s, cli, watch, calls: cmd => read(calls).trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(c => c.args[0] === cmd), log: () => read(join(s.dir, 'runs', 'authq-watch.log')) };
}
const count = (text, part) => text.split(part).length - 1;
const done = (text, line) => text.split('\n').filter(l => l.slice(9).startsWith(line)).length; // 「09:00:00 」 뒤가 바로 그 글인 줄 = 됐다는 기록

for (const [code, err] of [
  [2, '세션 접두사 "h" 가 2개에 걸립니다. 더 길게 쓰세요.'],
  [3, '질문이 떠 있습니다: The screen shows a question'],
  [3, '질문이 떠 있습니다. 화면을 읽고 키로 답하세요'],
  [4, '세션을 찾지 못했습니다: hhhh8888'],
  [12, '에이전트 입력칸이 아직 없어 보내지 않았다'],
  [14, '입력창에 다른 글이 있다 — 보내지 않았습니다'],
]) test(`의견 — 안 들어간 것이 확실한 clim 종료 ${code}(${err.slice(0, 16)})면 읽음으로 적지 않고 다음 회차에 한 번 전달`, () => {
  const s = climSandbox();
  s.q('feedback', '이 건은 하지 마세요'); s.q('config', 'feedback-to', 'hhhh8888');
  s.watch({ send: [code, err] }, { times: 3 });
  assert.match(s.q('feedback', '--peek').stdout, /이 건은 하지 마세요/);
  assert.equal(count(s.log(), `종료 ${code}`), 1, s.log());
  assert.equal(done(s.log(), '알림 → hhhh8888'), 0);
  s.watch({ send: [0, ''] }, { times: 2 });
  assert.deepEqual(s.calls('send').map(c => c.code), [code, code, code, 0]);
  assert.match(s.q('feedback', '--peek').stdout, /새 의견 없음/);
  assert.equal(done(s.log(), '알림 → hhhh8888'), 1);
});

for (const [code, err] of [
  [1, '실패: 모르는 오류'],
  [3, '질문 대기 중이라 Enter를 보내지 않았습니다.'],
  [4, '글은 들어갔고 제출은 확인하지 못했습니다(확인 중 세션이 풀림).'],
  [5, 'API 에 연결하지 못했습니다: http://127.0.0.1:1'],
  [6, '경고: 보낸 글의 앞부분(24자)이 화면에 보이지 않습니다'],
  [8, '제출 미확인(종료 8). 본문을 다시 보내지 말 것'],
  [14, '입력창에 다른 글이 함께 있다 — 자동 제출을 중단했습니다(종료 14).'],
]) test(`의견 — 들어갔는지 모르는 clim 종료 ${code}(${err.slice(0, 16)})는 다시 보내지 않고 로그에 남긴다`, () => {
  const s = climSandbox();
  s.q('feedback', '이 건은 하지 마세요'); s.q('config', 'feedback-to', 'hhhh8888');
  s.watch({ send: [code, err] }, { times: 2 });
  assert.equal(s.calls('send').length, 1);
  assert.equal(count(s.log(), `종료 ${code}`), 1, s.log());
  assert.equal(done(s.log(), '알림 → hhhh8888'), 0);
});

test('의견 — 알림 명령이 없으면(ENOENT) 읽음으로 적지 않는다', () => {
  const s = climSandbox();
  s.q('feedback', '이 건은 하지 마세요'); s.q('config', 'feedback-to', 'hhhh8888');
  s.watch({}, { AUTHQ_SEND_CMD: join(s.dir, 'none') + ' send' });
  assert.match(s.q('feedback', '--peek').stdout, /이 건은 하지 마세요/); assert.match(s.log(), /ENOENT/);
});

function waitingOtp() {
  const s = climSandbox();
  s.q('add', '--service', '시험 가입', '--type', 'recaptcha-start', '--human', '로그인', '--lane', 'aaaa1111', '--otp', '--ready');
  s.q('set', 'A01', '--state', 'waiting_human');
  rmSync(join(s.dir, 'calls.jsonl'), { force: true });
  return s;
}

test('사람 알림 — 안 올라갔으면 알린 것으로 적지 않고 다음 회차에 다시, 레인에는 올라간 뒤 한 번만', () => {
  const s = waitingOtp();
  s.watch({ inbox: [5, 'AI Control API 가 꺼져 있습니다'] }, { times: 3 });
  assert.equal(s.json().items[0].notifiedAt, undefined);
  assert.deepEqual([s.calls('inbox').length, s.calls('send').length, count(s.log(), '종료 5'), done(s.log(), '사람 inbox:')], [3, 0, 1, 0], s.log());
  s.watch({ inbox: [0, ''] }, { times: 2 });
  assert.ok(s.json().items[0].notifiedAt); assert.equal(s.json().items[0].urgentNotified, undefined);
  assert.deepEqual([s.calls('inbox').length, s.calls('send').length, done(s.log(), '사람 inbox:')], [4, 1, 1]);
});

test('사람 알림 — clim 이 부른 세션을 몰라 2 로 끝나면 그 줄의 레인 이름으로 올린다', () => {
  const s = waitingOtp();
  s.watch({ inbox: [2, '어느 세션의 요청인지 모릅니다.'], withSession: [0, ''] }, { times: 2 });
  assert.deepEqual(s.calls('inbox').map(c => c.args.slice(3)), [[], ['--session', 'aaaa1111']]);
  assert.ok(s.json().items[0].notifiedAt);
});

// ---------- 레인 알림 — 안 들어간 것이 확실하면 감시기가 다음 회차에 한 번 더 ----------
const TYPING = [14, '입력창에 다른 글이 있다 — 보내지 않았습니다'], BOOTING = [12, '에이전트 입력칸이 아직 없어 보내지 않았다'];
const DONE_SNAP = [{ id: 'A01', targetId: 'ABCDEF1234', url: 'https://example.com/main', title: 'x', snap: { body: '25:14연장하기 로그아웃', vis: { 로그아웃: 1, 로그인: 0, 마이페이지: 1 }, inputs: [] } }];
function laneRow(type = 'qr-kakao') {
  const s = climSandbox();
  s.q('add', '--service', '시험', '--type', type, '--human', '인증', '--lane', 'aaaa1111', '--tab', 'ABCDEF1234', '--deadline', '2099-01-01', '--no-parent-check', '--ready');
  s.sent = part => s.calls('send').filter(c => c.args[2].includes(part)).map(c => c.code);
  return s;
}

test('레인 알림 — 인증 확인이 안 들어가면 다음 회차에 한 번 더 · 들어간 뒤에는 안 보냄', () => {
  const s = laneRow();
  s.watch({ send: TYPING }, { times: 3, snaps: DONE_SNAP });
  assert.equal(s.json().items[0].state, 'verified');
  assert.deepEqual(s.sent('인증 확인'), [14, 14, 14]); assert.equal(count(s.log(), '종료 14'), 1, s.log());
  s.q('comment', 'A01', '메모');                                                 // 같은 상태의 기록이 더 붙어도 잊지 않는다
  s.watch({}, { times: 2 });
  assert.deepEqual(s.sent('인증 확인'), [14, 14, 14, 0]);
});

test('레인 알림 — 들어갔는지 모르면 다시 보내지 않는다', () => {
  const s = laneRow();
  s.watch({ send: [8, '제출 미확인(종료 8)'] }, { times: 2, snaps: DONE_SNAP });
  s.watch({}, { times: 2 });
  assert.deepEqual(s.sent('인증 확인'), [8]);
});

test('레인 알림 — 그사이 줄이 다음 단계로 갔으면 옛 글은 버린다', () => {
  const s = laneRow();
  s.watch({ send: BOOTING }, { snaps: DONE_SNAP });
  s.q('ack', 'A01');
  s.watch({}, { times: 2 });
  assert.deepEqual(s.sent('인증 확인'), [12]);
});

test('go · finish · 레인 넘김 — 안 들어가면 그렇게 말하고 감시기가 새 레인까지 한 번 보낸다(줄은 이미 바뀌어 종료 0)', () => {
  for (const [type, part, ...cmd] of [['pass-nice', '사람이 지금 한다고 함', 'go', 'A01'], ['qr-kakao', '사람이 끝냄', 'finish', 'A01'], ['qr-kakao', '이어받음', 'set', 'A01', '--lane', 'bbbb2222', '--tell']]) {
    const s = laneRow(type), r = s.cli({ send: TYPING }, ...cmd);
    assert.equal(r.status, 0); assert.match(r.stdout, /아직 안 들어감\(종료 14\)/, cmd[0]);
    s.watch({}, { times: 2 });
    assert.deepEqual(s.sent(part), [14, 0], cmd[0]);
    assert.equal(s.calls('send').at(-1).args[1], cmd[0] === 'set' ? 'bbbb2222' : 'aaaa1111');
    assert.match(s.cli({ send: [8, '제출 미확인'] }, ...(cmd[0] === 'set' ? ['set', 'A01', '--lane', 'cccc3333', '--tell'] : cmd)).stdout, /확인 못 함\(종료 8\)/);
    s.watch({}); assert.equal(s.sent(part).length, 3, cmd[0]);
  }
});

// ---------- 의견 읽음 — 「몇 개까지」가 아니라 실제로 보낸 그 의견들만 ----------
const sentOpinions = s => s.calls('send').filter(c => c.code === 0).flatMap(c => c.args[2].match(/의견-\d+/g));
const nth = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `의견-${from + i}`);

test('의견 — 거절된 사이 쌓여 10건이 넘어도 하나도 빠지지 않고 한 번씩 간다', () => {
  const s = climSandbox();
  s.q('config', 'feedback-to', 'hhhh8888'); s.q('feedback', '의견-1');
  s.watch({ send: TYPING });
  for (const t of nth(2, 12)) s.q('feedback', t);
  s.watch({}); assert.deepEqual(sentOpinions(s), nth(1, 10)); assert.match(s.q('feedback', '--peek').stdout, /의견-11/);
  s.watch({}, { times: 2 }); assert.deepEqual(sentOpinions(s), nth(1, 12));
});

test('의견 — 거절되는 사이 다른 실행이 보낸 새 의견은 안 읽음으로 되돌리지 않는다', () => {
  const s = climSandbox();
  s.q('config', 'feedback-to', 'hhhh8888'); s.q('feedback', '의견-1');
  s.watch({ send: TYPING, meanwhile: [[join(TOOLS, 'authq.mjs'), 'feedback', '의견-2'], [join(TOOLS, 'authq-watch.mjs'), '--once']] });
  assert.deepEqual(sentOpinions(s), ['의견-2']);
  s.watch({}, { times: 2 }); assert.deepEqual(sentOpinions(s), ['의견-2', '의견-1']);
  assert.equal(readFileSync(join(s.dir, 'feedback.seen'), 'utf8'), '2');         // 빈틈이 없어지면 다시 개수 — 옛 코드로 도는 감시기도 읽는다
});

test('의견 — 옛 읽음 형식(개수)을 읽어 이미 본 의견을 다시 보내지 않는다', () => {
  const s = climSandbox();
  s.q('config', 'feedback-to', 'hhhh8888'); for (const t of nth(1, 3)) s.q('feedback', t);
  writeFileSync(join(s.dir, 'feedback.seen'), '2');
  s.watch({}, { times: 2 }); assert.deepEqual(sentOpinions(s), ['의견-3']);
});

test('레인 알림 — 거절된 go · finish 를 사람이 다시 쳐서 들어갔거나 모르면 감시기가 또 보내지 않는다', () => {
  for (const [type, part, cmd] of [['pass-nice', '사람이 지금 한다고 함', 'go'], ['qr-kakao', '사람이 끝냄', 'finish']]) for (const again of [[0, ''], [8, '제출 미확인']]) {
    const s = laneRow(type);
    s.cli({ send: TYPING }, cmd, 'A01'); s.cli({ send: again }, cmd, 'A01');
    s.watch({}, { times: 2 });
    assert.deepEqual(s.sent(part), [14, again[0]], cmd);
  }
});

test('레인 알림 — 앞 레인에 보내는 사이 끝난 줄의 옛 「시작」은 보내지 않는다', () => {
  const s = laneRow('pass-nice');
  s.q('add', '--service', '둘째', '--type', 'pass-nice', '--human', '인증', '--lane', 'bbbb2222', '--deadline', '2099-01-01', '--no-parent-check');
  s.cli({ send: TYPING }, 'go', 'A01'); s.cli({ send: TYPING }, 'go', 'A02');
  s.watch({ meanwhile: [[join(TOOLS, 'authq.mjs'), 'finish', 'A02']] });
  assert.deepEqual(s.calls('send').filter(c => c.code === 0 && c.args[1] === 'bbbb2222').map(c => /끝냄/.test(c.args[2])), [true]);
  assert.deepEqual(s.sent('A01 사람이 지금'), [14, 0]);
});

test('사람 알림 — 올리는 사이 끝난 줄의 문자 인증 「시작」은 레인에 보내지 않는다', () => {
  const s = waitingOtp();
  s.watch({ meanwhile: [[join(TOOLS, 'authq.mjs'), 'finish', 'A01']] });
  assert.equal(s.calls('send').filter(c => /시작 —/.test(c.args[2])).length, 0);
});

test('알림 하나가 오류를 내도 뒤의 의견은 가고 감시기는 멈추지 않는다', () => {
  const s = laneRow('pass-nice');
  s.q('config', 'feedback-to', 'hhhh8888'); s.q('feedback', '의견-1');
  s.q('add', '--service', '둘째', '--type', 'pass-nice', '--human', '인증', '--lane', 'bbbb2222', '--deadline', '2099-01-01', '--no-parent-check');
  s.cli({ send: TYPING }, 'go', 'A01'); s.cli({ send: TYPING }, 'go', 'A02');
  const dropA02 = `const fs = require('fs'), f = ${JSON.stringify(join(s.dir, 'queue', 'queue.json'))}, q = JSON.parse(fs.readFileSync(f)); q.items = q.items.filter(i => i.id !== 'A02'); fs.writeFileSync(f, JSON.stringify(q))`;
  s.watch({ meanwhile: [['-e', dropA02]] });
  assert.equal(s.sent('A02').length, 1);                                   // 처음 거절된 go 하나뿐 — 줄이 사라져 다시 보내지 않는다
  assert.equal(s.sent('의견-1').at(-1), 0);
});
