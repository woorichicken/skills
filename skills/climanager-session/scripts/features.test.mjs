// Commands for app 1.38 and later: labels, relate, turns, usage, hooks, hide, checklist tags and stars, notices that ask for a reply.
// Same way as clim.test.mjs: the real script against a fake Control API on 127.0.0.1. No app needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLIM = join(dirname(fileURLToPath(import.meta.url)), 'clim.mjs');
const FEATURES = ['checklist-tags', 'checklist-star', 'notice-request-reply'];
const health = (version = '1.68.0', features = FEATURES) => ({ 'GET /v1/health': { app: 'CLI Manager', version, features } });
const A = { id: 'aaaa1111', name: 'Api', state: 'idle', awaitingInput: false, cwd: '/a', role: 'work', tags: ['release'] };
const B = { id: 'bbbb2222', name: 'Web', state: 'idle', awaitingInput: false, cwd: '/b' };
const failure = (status, code) => ({ __status: status, body: { error: { code, message: code } } });

async function fake(t, routes) {
    const requests = [];
    const table = { ...health(), 'GET /v1/sessions': [A, B], ...routes };
    const server = createServer((req, res) => {
        let raw = '';
        req.on('data', (chunk) => (raw += chunk));
        req.on('end', () => {
            const url = new URL(req.url, 'http://127.0.0.1');
            const key = `${req.method} ${url.pathname}`;
            requests.push({ key, search: url.search, body: raw ? JSON.parse(raw) : null });
            const answer = table[key] ?? failure(404, 'not_found');
            res.statusCode = answer.__status ?? 200;
            res.end(JSON.stringify(answer.__status ? answer.body : answer));
        });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const env = { ...process.env, CLIM_URL: `http://127.0.0.1:${server.address().port}`, CLIM_TOKEN: 'test-token', CLIM_POLICY_FILE: '/nonexistent/policy.md' };
    delete env.CLIMANAGER_SESSION_ID;
    delete env.CLIM_AUTO_GROUP;
    const run = (...args) => new Promise((resolve) => {
        execFile(process.execPath, [CLIM, ...args], { env, encoding: 'utf8' }, (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr }));
    });
    const writes = () => requests.filter((q) => !q.key.startsWith('GET '));
    return { run, requests, writes };
}

// ---------------------------------------------------------------- labels

test('sessions: --role and --tag go into the query and labels show on the row', async (t) => {
    const api = await fake(t, {});
    const r = await api.run('sessions', '--all', '--role', 'work', '--tag', 'release');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(api.requests.find((q) => q.key === 'GET /v1/sessions').search, '?scope=all&role=work&tag=release');
    assert.match(r.stdout, /Api \[work\] #release/);
});

test('labels on an older app stop before the call: it would ignore them and answer 200', async (t) => {
    const api = await fake(t, health('1.37.0', []));
    for (const args of [['sessions', '--role', 'work'], ['open', '/x', '--tag', 'release'], ['label', 'aaaa', '--role', 'lead']]) {
        const r = await api.run(...args);
        assert.equal(r.status, 1, args.join(' '));
        assert.match(r.stderr, /needs CLI Manager 1\.38\.0\+/);
    }
    assert.deepEqual(api.writes(), []);
});

test('open: --role and --tag reach the body, a wrong role is a usage error', async (t) => {
    const api = await fake(t, { 'POST /v1/sessions': { session: { ...A, workspaceName: 'w' }, promptSent: false } });
    assert.equal((await api.run('open', '/x', '--role', 'lead', '--tag', 'a,b', '--tag', 'c')).status, 0);
    assert.deepEqual([api.writes()[0].body.role, api.writes()[0].body.tags], ['lead', ['a', 'b', 'c']]);
    assert.equal((await api.run('open', '/x', '--role', 'boss')).status, 2);
    assert.equal(api.writes().length, 1);
});

test('label: --tag replaces, --add-tag keeps the ones there, --role none clears, no option only reads', async (t) => {
    const api = await fake(t, { 'GET /v1/sessions/aaaa1111': A, 'POST /v1/sessions/aaaa1111/labels': A });
    for (const args of [['--tag', 'x'], ['--add-tag', 'x'], ['--clear-tags', '--role', 'none'], []]) {
        const r = await api.run('label', 'aaaa', ...args);
        assert.equal(r.status, 0, r.stderr);
        assert.match(r.stdout, /\[work\] #release/);
    }
    assert.deepEqual(api.writes().map((q) => q.body), [{ tags: ['x'] }, { tags: ['release', 'x'] }, { role: null, tags: [] }]);
    assert.equal((await api.run('label', 'aaaa', '--tag', 'x', '--clear-tags')).status, 2);
});

// ---------------------------------------------------------------- pairs, turns, usage

test('relate and unrelate send one pair, and say when nothing changed', async (t) => {
    const api = await fake(t, {
        'POST /v1/sessions/aaaa1111/relations': { added: false, relations: [] },
        'DELETE /v1/sessions/aaaa1111/relations/bbbb2222': { removed: true, relations: [] }
    });
    assert.match((await api.run('relate', 'aaaa', 'bbbb')).stdout, /already related/);
    assert.match((await api.run('unrelate', 'aaaa', 'bbbb')).stdout, /pair removed/);
    assert.deepEqual(api.writes()[0].body, { child: 'bbbb2222' });
    assert.equal((await api.run('relate', 'aaaa')).status, 2);
});

test('unrelate: a pair the user made is refused with the app\'s code', async (t) => {
    const api = await fake(t, { 'DELETE /v1/sessions/aaaa1111/relations/bbbb2222': failure(409, 'added_by_user') });
    const r = await api.run('unrelate', 'aaaa', 'bbbb');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /added_by_user/);
});

test('turns: whole words, who said them, no thinking', async (t) => {
    const long = 'word '.repeat(100).trim();
    const api = await fake(t, {
        'GET /v1/sessions/aaaa1111/turns': {
            agent: 'claude', total: 9, working: true, turns: [
                { role: 'user', via: { from: 'Lead' }, parts: [{ kind: 'text', text: 'go' }] },
                { role: 'assistant', parts: [{ kind: 'thinking', text: 'secret plan' }, { kind: 'tool', name: 'Bash' }, { kind: 'text', text: long }] }
            ]
        }
    });
    const r = await api.run('turns', 'aaaa', '--limit', '2');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(api.requests.at(-1).search, '?limit=2');
    assert.match(r.stdout, /2 of 9 turns · working/);
    assert.match(r.stdout, /from Lead\ngo/);
    assert.ok(r.stdout.includes(long) && r.stdout.includes('[tool Bash]') && !r.stdout.includes('secret plan'));
    for (const bad of ['0', '201', 'x']) assert.equal((await api.run('turns', 'aaaa', '--limit', bad)).status, 2);
});

test('usage: percent per window, and a missing reading is not 0%', async (t) => {
    const api = await fake(t, { 'GET /v1/usage': { claude: null, codex: { weekly: { usedPercent: 49.6, resetsAt: null } } } });
    const r = await api.run('usage');
    assert.match(r.stdout, /Claude {2}no reading yet\nCodex {3}week 50%/);
});

// ---------------------------------------------------------------- notices and checklists

test('notice new --request-reply: sent only to an app that knows it', async (t) => {
    const made = { notice: { id: 'n1n1n1n1', prefix: '[Notice]', text: 'x', targetLabel: 'all', sessions: [] } };
    const api = await fake(t, { 'POST /v1/notices': made });
    assert.equal((await api.run('notice', 'new', 'x', '--all', '--request-reply')).status, 0);
    assert.equal(api.writes()[0].body.requestReply, true);
    const old = await fake(t, { ...health('1.66.0', ['checklist-tags']), 'POST /v1/notices': made });
    assert.equal((await old.run('notice', 'new', 'x', '--all', '--request-reply')).status, 1);
    assert.deepEqual(old.writes(), []);
});

const list = { id: 'c0ffee00-1', title: 'Ship', done: 0, total: 1, items: [{ n: 1, text: 'build', done: false }], tags: ['old'], starred: false };

test('checklist tag and star: read first, then send the revision that was read', async (t) => {
    const api = await fake(t, { 'GET /v1/checklists/Ship': { checklist: list, headRev: 'r1' }, 'POST /v1/checklists/c0ffee00-1': { checklist: { ...list, tags: ['a b', 'c'], starred: true } } });
    const r = await api.run('checklist', 'tag', 'Ship', 'a b', 'c');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /★ Ship .* #a b #c/);
    assert.equal((await api.run('checklist', 'star', 'Ship')).status, 0);
    assert.equal((await api.run('checklist', 'star', 'Ship', '--undo')).status, 0);
    assert.deepEqual(api.writes().map((q) => [q.search, q.body]), [['?rev=r1', { tags: ['a b', 'c'] }], ['?rev=r1', { starred: true }], ['?rev=r1', { starred: false }]]);
    assert.equal((await api.run('checklist', 'tag', 'Ship')).status, 2);
});

test('checklist tag: a change made meanwhile, or a list on a Mac with an older app, changes nothing', async (t) => {
    const raced = await fake(t, { 'GET /v1/checklists/Ship': { checklist: list, headRev: 'r1' }, 'GET /v1/checklists/c0ffee00-1': { checklist: { ...list, tags: ['theirs'] } }, 'POST /v1/checklists/c0ffee00-1': failure(409, 'changed_since') });
    const r = await raced.run('checklist', 'tag', 'Ship', 'mine');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /changed after it was read[\s\S]*#theirs/);
    assert.equal(raced.writes().length, 1);
    const { starred, ...older } = list;
    const old = await fake(t, { 'GET /v1/checklists/Ship': { checklist: older, headRev: 'r1' } });
    assert.equal((await old.run('checklist', 'star', 'Ship')).status, 1);
    assert.deepEqual(old.writes(), []);
});

test('checklists --tag and checklist new --tag; rename-item keeps the item', async (t) => {
    const api = await fake(t, { 'GET /v1/checklists': { checklists: [list] }, 'POST /v1/checklists': { checklist: list, created: true }, 'POST /v1/checklists/Ship/items/1': { checklist: list } });
    assert.equal((await api.run('checklists', '--tag', 'old')).status, 0);
    assert.equal(api.requests.at(-1).search, '?status=open&tag=old');
    assert.equal((await api.run('checklist', 'new', 'Ship', 'build', '--tag', 'x')).status, 0);
    assert.equal((await api.run('checklist', 'rename-item', 'Ship', '1', 'build twice')).status, 0);
    assert.deepEqual(api.writes().map((q) => q.body), [{ tags: ['x'], title: 'Ship', items: ['build'] }, { text: 'build twice' }]);
});

// ---------------------------------------------------------------- hooks

const hook = { id: 'abcd1234-1', ownerId: 'me', rev: 'h1', name: 'House rules', text: 'Read @~/rules.md', enabled: true, muted: false, when: ['start', 'compact'], target: { all: true }, macs: 'group', files: [], delivery: [{ id: 'mini', status: 'Update needed' }] };
const hooksState = { hooks: [hook], removed: [], receiving: true, group: { me: 'me', macs: [{ id: 'me', name: 'Desk' }, { id: 'mini', name: 'Mini' }] } };

test('hooks: the list says who gets it, where, and which Mac is behind', async (t) => {
    const api = await fake(t, { 'GET /v1/hooks': hooksState });
    const r = await api.run('hooks');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /abcd1234 {2}on {2}House rules {2}\(all · start\+compact · every Mac\)\n {4}Mini: Update needed/);
    assert.match((await api.run('hooks', 'show', 'house rules')).stdout, /Read @~\/rules\.md/);
});

test('hooks add: target, time and Macs reach the body; text and a target are required', async (t) => {
    const api = await fake(t, { 'GET /v1/hooks': hooksState, 'POST /v1/hooks': { hook } });
    assert.equal((await api.run('hooks', 'add', 'N', '--text', 'T', '--role', 'work,lead', '--tag', 'x', '--when', 'compact', '--mac', 'this', '--mac', 'mini', '--off')).status, 0);
    assert.deepEqual(api.writes()[0].body, { for: { roles: ['work', 'lead'], tags: ['x'] }, text: 'T', when: ['compact'], macs: ['me', 'mini'], name: 'N', enabled: false });
    assert.equal((await api.run('hooks', 'add', 'N', '--text', 'T')).status, 2);
    assert.equal((await api.run('hooks', 'add', 'N', '--all')).status, 2);
    assert.equal((await api.run('hooks', 'add', 'N', '--text', 'T', '--all', '--role', 'work')).status, 2);
    assert.equal(api.writes().length, 1);
});

test('hooks: changes carry owner and revision once; turning on what is on sends nothing', async (t) => {
    const api = await fake(t, { 'GET /v1/hooks': hooksState, 'PATCH /v1/hooks/abcd1234-1': { hook }, 'DELETE /v1/hooks/abcd1234-1': {}, 'POST /v1/hooks/abcd1234-1/mute': { hook } });
    assert.match((await api.run('hooks', 'on', 'abcd')).stdout, /already on/);
    assert.equal((await api.run('hooks', 'off', 'abcd')).status, 0);
    assert.equal((await api.run('hooks', 'mute', 'abcd')).status, 0);
    assert.equal((await api.run('hooks', 'edit', 'abcd', '--name', 'New')).status, 0);
    assert.equal((await api.run('hooks', 'rm', 'abcd')).status, 0);
    assert.deepEqual(api.writes().map((q) => q.body), [{ enabled: false }, { muted: true }, { name: 'New' }, null]);
    assert.ok(api.writes().every((q) => q.search === '?ownerId=me&rev=h1'));
});

test('hooks: an option of another action stops the call, so rm --mac this cannot remove it everywhere', async (t) => {
    const api = await fake(t, { 'GET /v1/hooks': hooksState });
    for (const args of [['rm', 'abcd', '--mac', 'this'], ['off', 'abcd', '--mac', 'this'], ['edit', 'abcd'], ['receive', 'maybe'], ['nope']]) assert.equal((await api.run('hooks', ...args)).status, 2, args.join(' '));
    assert.deepEqual(api.writes(), []);
});

test('hooks: a lost answer says to look first; an older app is refused before anything is sent', async (t) => {
    const lost = await fake(t, { 'GET /v1/hooks': hooksState, 'PATCH /v1/hooks/abcd1234-1': failure(502, 'unavailable') });
    const r = await lost.run('hooks', 'off', 'abcd');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /may or may not have changed/);
    assert.equal(lost.writes().length, 1);
    const old = await fake(t, { ...health('1.66.0'), 'GET /v1/hooks': hooksState });
    assert.match((await old.run('hooks', 'rm', 'abcd')).stderr, /needs CLI Manager 1\.67\.0\+/);
    assert.deepEqual(old.writes(), []);
});

// ---------------------------------------------------------------- hide

const rule = { id: 'build', name: 'Build reports', text: '[Build]', match: 'startsWith', action: 'hide', enabled: true, index: 0, rev: 'q1' };

test('hide: kinds and rules in one list; one kind is read or changed', async (t) => {
    const api = await fake(t, { 'GET /v1/chat-visibility': { messageVisibility: { notice: 'dim' } }, 'GET /v1/hide-rules': { rules: [rule] }, 'PATCH /v1/chat-visibility/notice': { kind: 'notice', action: 'hide' } });
    assert.match((await api.run('hide')).stdout, /notice {2}dim\n\n1 {2}build {2}on {2}Build reports {2}startsWith "\[Build\]" → hide/);
    assert.match((await api.run('hide', 'notice', 'hide')).stdout, /notice {2}hide/);
    assert.equal((await api.run('hide', 'notice', 'gone')).status, 2);
    assert.deepEqual(api.writes().map((q) => q.body), [{ action: 'hide' }]);
});

test('hide rule: add, move and remove send only what was given, with the revision', async (t) => {
    const api = await fake(t, { 'GET /v1/hide-rules': { rules: [rule] }, 'POST /v1/hide-rules': { rule, created: true }, 'PATCH /v1/hide-rules/build': { rule }, 'DELETE /v1/hide-rules/build': {} });
    assert.equal((await api.run('hide', 'rule', 'add', 'Build reports', '--text', '[Build]', '--action', 'dim', '--at', '2')).status, 0);
    assert.equal((await api.run('hide', 'rule', 'edit', 'build', '--at', '1')).status, 0);
    assert.equal((await api.run('hide', 'rule', 'off', 'Build reports')).status, 0);
    assert.equal((await api.run('hide', 'rule', 'rm', 'build')).status, 0);
    assert.deepEqual(api.writes().map((q) => [q.search, q.body]), [['', { text: '[Build]', action: 'dim', index: 1, name: 'Build reports' }], ['?rev=q1', { index: 0 }], ['?rev=q1', { enabled: false }], ['?rev=q1', null]]);
    assert.equal((await api.run('hide', 'rule', 'add', 'x')).status, 2);
    assert.equal((await api.run('hide', 'rule', 'rm', 'build', '--text', 'x')).status, 2);
});
