// node --test scripts/*.test.mjs
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
import { parsePluginManifest, pluginNetworkOrigin, versionSatisfies } from './manifest.mjs'
import { checkPlugin } from './check-plugin.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const scratch = mkdtempSync(join(tmpdir(), 'plugin-tests-'))
const fixtures = join(scratch, 'fixtures.noindex')
mkdirSync(fixtures)
after(() => rmSync(scratch, { recursive: true, force: true }))
const base = { id: 'demo-plug', name: 'Demo', version: '0.1.0' }
const withServer = { ...base, server: 's.mjs' }
const triggers = ['@', '&', '%', '+', '=', '^', ';', '|']
const denied = ['/', '!', '?', '$', ':', '#', '~', '.', '-', '*', '>', '`', '"', "'", '\\', 'x', '&&', '', 5]
const cases = [
    base,
    { ...base, id: 'A' },
    { ...base, id: '-x' },
    { ...base, id: 'x'.repeat(41) },
    { ...base, name: '  ' },
    { ...base, version: undefined },
    { ...base, requires: { climanager: '>=1.40.0' } },
    { ...base, requires: { climanager: '~1.40' } },
    { ...base, server: 'dist/server.js' },
    { ...base, server: '../server.js' },
    { ...base, server: '.hidden/server.js' },
    { ...base, server: 'server.py' },
    { ...base, server: 'server.ts' },
    { ...base, panel: { entry: 'panel/index.html' } },
    { ...base, panel: { entry: '/abs/index.html' } },
    { ...base, panel: { title: 'T', entry: 'panel/page.txt' } },
    { ...base, mentions: { title: 'M' } },
    { ...base, server: 's.mjs', mentions: { title: 'M' } },
    { ...base, network: ['api.example.com', 'https://api.example.com:8443', 'http://localhost:3000'] },
    { ...base, network: ['http://example.com'] },
    { ...base, network: ['https://example.com/path'] },
    { ...base, network: ['*.example.com'] },
    { ...base, network: Array.from({ length: 17 }, (_, i) => `h${i}.example.com`) },
    { ...base, description: ` multi\n line \t text ${'x'.repeat(400)}` },
    { ...base, feedback: true },
    { ...base, feedback: false },
    { ...base, feedback: null },
    { ...base, feedback: 'yes' },
    ...[...triggers, ...denied, null].map((trigger) => ({ ...withServer, mentions: { title: 'M', trigger } })),
    { ...base, usage: { title: 'Budget' } },
    ...[null, {}, { title: false }, { title: '  ' }, { title: 'Budget' }, { title: 'a'.repeat(41) }].map((usage) => ({ ...withServer, usage }))
]

test('the rules match what the app documents', () => {
    assert.ok('manifest' in parsePluginManifest(JSON.stringify(base)))
    assert.match(parsePluginManifest(JSON.stringify(cases[1])).error, /"id"/)
    assert.match(parsePluginManifest(JSON.stringify(cases[9])).error, /"server"/)
    assert.match(parsePluginManifest(JSON.stringify(cases[16])).error, /needs a "server"/)
    assert.equal(pluginNetworkOrigin('api.example.com'), 'https://api.example.com')
    assert.equal(pluginNetworkOrigin('http://example.com'), null)
    assert.equal(versionSatisfies('1.40.0', '>=1.40.0'), true)
    assert.equal(versionSatisfies('1.39.1', '>=1.40.0'), false)
    assert.equal(versionSatisfies('2.0.0', '^1.40.0'), false)
    assert.match(parsePluginManifest('{').error, /not valid JSON/)
})

test('"feedback" is true, false or absent — the copy keeps it as null when absent', () => {
    assert.equal(parsePluginManifest(JSON.stringify(base)).manifest.feedback, null)
    assert.equal(parsePluginManifest(JSON.stringify(cases[24])).manifest.feedback, true)
    assert.equal(parsePluginManifest(JSON.stringify(cases[25])).manifest.feedback, false)
    assert.equal(parsePluginManifest(JSON.stringify(cases[26])).manifest.feedback, null)
    assert.match(parsePluginManifest(JSON.stringify(cases[27])).error, /"feedback" must be true or false/)
})

test('Chat menus use @ by default and explain refused triggers', () => {
    const menu = (trigger) => parsePluginManifest(JSON.stringify({ ...withServer, mentions: { trigger } }))
    for (const trigger of [null, undefined]) assert.deepEqual(menu(trigger).manifest.mentions, { title: base.name, trigger: '@' })
    for (const trigger of triggers) assert.equal(menu(trigger).manifest.mentions.trigger, trigger)
    for (const trigger of denied) assert.match(menu(trigger).error, /"mentions.trigger"/)
    assert.match(menu('/').error, /is taken: commands and skills/)
    assert.match(menu('x').error, /is not one the app opens a menu for/)
    assert.match(menu('&&').error, /must be one character/)
})

test('usage needs a server and a nonempty title, normalized to one line and 40 characters', () => {
    const usage = (value) => parsePluginManifest(JSON.stringify({ ...withServer, usage: value }))
    assert.ok(!('usage' in usage(undefined).manifest))
    assert.match(parsePluginManifest(JSON.stringify({ ...base, usage: { title: 'Budget' } })).error, /"usage" needs a "server"/)
    for (const value of [null, {}, { title: false }, { title: '  ' }]) assert.match(usage(value).error, /"usage.title" is missing/)
    assert.deepEqual(usage({ title: '  My\n budget ' }).manifest.usage, { title: 'My budget' })
    assert.equal(usage({ title: 'x'.repeat(41) }).manifest.usage.title, 'x'.repeat(40))
})

// The copy must say what the app says. Runs only with CLIMANAGER_REPO=<a checkout of the app>.
const repo = process.env.CLIMANAGER_REPO ?? ''
const appFile = join(repo, 'src/main/plugins/pluginManifest.ts')
test('the copy answers like the app for every case', { skip: (!repo || !existsSync(appFile)) && 'set CLIMANAGER_REPO to an app checkout' }, async () => {
    const dir = mkdtempSync(join(fixtures, 'pm-'))
    const copy = join(dir, 'pm.mts')
    copyFileSync(join(repo, 'src/shared/plugins.ts'), join(dir, 'plugins.mts'))
    writeFileSync(copy, readFileSync(appFile, 'utf8').replace("from '../../shared/plugins'", "from './plugins.mts'"))
    const script = `import { parsePluginManifest, versionSatisfies } from ${JSON.stringify(pathToFileURL(copy).href)}
const cases = JSON.parse(process.argv[1]); const versions = JSON.parse(process.argv[2])
console.log(JSON.stringify({ m: cases.map((c) => parsePluginManifest(c)), v: versions.map(([a, r]) => versionSatisfies(a, r)) }))`
    const raws = cases.map((c) => JSON.stringify(c)).concat(['{', '[]', 'null'])
    const versions = [['1.40.0', '>=1.40.0'], ['1.40.0', '^1.39.0'], ['0.3.1', '^0.3.0'], ['0.4.0', '^0.3.0'], ['1.40.0', '1.40.0'], ['1.40.1', '=1.40.0']]
    const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script, JSON.stringify(raws), JSON.stringify(versions)], { encoding: 'utf8' })
    const app = JSON.parse(out)
    assert.deepEqual(raws.map((r) => parsePluginManifest(r)), app.m)
    assert.deepEqual(versions.map(([a, r]) => versionSatisfies(a, r)), app.v)
})

const make = (files) => {
    const dir = mkdtempSync(join(fixtures, 'plug-'))
    for (const [name, body] of Object.entries(files)) {
        mkdirSync(join(dir, name, '..'), { recursive: true })
        writeFileSync(join(dir, name), body)
    }
    return dir
}
const manifest = (extra) => JSON.stringify({ ...base, server: 'server.mjs', mentions: { title: 'M' }, ...extra })
const levels = (results) => results.map((r) => r.level)

test('the template passes the whole check, server included', async () => {
    const dir = join(mkdtempSync(join(fixtures, 'tpl-')), 'p')
    const made = spawnSync(process.execPath, [join(here, 'new-plugin.mjs'), dir, '--id', 'demo-plug', '--name', 'Demo'], { encoding: 'utf8' })
    assert.equal(made.status, 0, made.stderr)
    const results = await checkPlugin(dir, { run: true, calls: ['items.list'] })
    assert.deepEqual(levels(results).filter((l) => l !== 'pass'), [], JSON.stringify(results))
    // refuses a folder that is not empty
    assert.equal(spawnSync(process.execPath, [join(here, 'new-plugin.mjs'), dir, '--id', 'demo-plug', '--name', 'Demo']).status, 1)
})

test('missing files and links out of the folder fail', async () => {
    const dir = make({ 'climanager-plugin.json': manifest({ panel: { entry: 'panel/index.html' } }) })
    let results = await checkPlugin(dir)
    assert.equal(levels(results).filter((l) => l === 'fail').length, 2)
    const outside = make({ 'evil.mjs': '' })
    symlinkSync(join(outside, 'evil.mjs'), join(dir, 'server.mjs'))
    results = await checkPlugin(dir)
    assert.ok(results.some((r) => r.level === 'fail' && /leaves the folder/.test(r.what)))
})

test('a server that ignores stdin closing, answers slowly or not at all is caught', async () => {
    const timer = make({
        'climanager-plugin.json': manifest(),
        'server.mjs': `import { createInterface } from 'node:readline'
setInterval(() => {}, 1000)
createInterface({ input: process.stdin }).on('line', (l) => { const r = JSON.parse(l); setTimeout(() => process.stdout.write(JSON.stringify({ id: r.id, result: [] }) + '\\n'), r.method === 'mentions.search' ? 1800 : 0) })`
    })
    const results = await checkPlugin(timer, { run: true })
    const fails = results.filter((r) => r.level === 'fail').map((r) => r.what)
    assert.ok(fails.some((w) => /did not answer in 1500/.test(w)), fails.join('\n'))
    assert.ok(fails.some((w) => /kept running/.test(w)), fails.join('\n'))
    const crash = make({ 'climanager-plugin.json': manifest(), 'server.mjs': 'process.exit(3)' })
    assert.ok((await checkPlugin(crash, { run: true })).some((r) => r.level === 'fail' && /exited at start/.test(r.what)))
})

test('the app version gate', async () => {
    const dir = make({ 'climanager-plugin.json': JSON.stringify({ ...base, requires: { climanager: '>=1.40.0' } }) })
    assert.ok((await checkPlugin(dir, { appVersion: '1.39.1' })).some((r) => r.level === 'fail' && /stays off/.test(r.what)))
    assert.ok(!(await checkPlugin(dir, { appVersion: '1.40.0' })).some((r) => r.level === 'fail'))
    assert.equal(JSON.parse(readFileSync(join(dir, 'climanager-plugin.json'), 'utf8')).id, 'demo-plug')
})

test('the CLI checks a folder even when the script is a symlink', () => {
    const dir = make({})
    const link = join(dir, 'check plugin.mjs')
    symlinkSync(join(here, 'check-plugin.mjs'), link)
    const result = spawnSync(process.execPath, [link, dir], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stdout, /no climanager-plugin\.json/)
})

test('the manifest is a regular file of at most 256 KB', async () => {
    const file = 'climanager-plugin.json'
    const dir = make({ [file]: JSON.stringify(base).padEnd(256 * 1024) })
    assert.ok(!levels(await checkPlugin(dir)).includes('fail'))
    const linked = make({})
    symlinkSync(join(dir, file), join(linked, file))
    assert.match((await checkPlugin(linked))[0].what, /plain file/)
    writeFileSync(join(dir, file), JSON.stringify(base).padEnd(256 * 1024 + 1))
    assert.match((await checkPlugin(dir))[0].what, /larger than 256 KB/)
})

test('the checker shows the chosen menu and usage title', async () => {
    const dir = make({
        'climanager-plugin.json': manifest({ mentions: { trigger: '&', title: 'Issues' }, usage: { title: 'Budget' } }),
        'server.mjs': ''
    })
    const results = await checkPlugin(dir)
    assert.match(results[0].what, /menu & Issues · usage Budget/)
    assert.ok(!levels(results).includes('fail'))
})

test('--run calls usage.read with empty params and checks the response without logging its contents', async () => {
    const readAt = new Date().toISOString()
    const response = (windows) => ({ readAt, services: [{ name: 'Example', rows: [{ windows }] }] })
    const check = (result) => checkPlugin(make({
        'climanager-plugin.json': manifest({ mentions: null, usage: { title: 'Budget' }, requires: { climanager: '>=1.65.0' } }),
        'server.mjs': `import { createInterface } from 'node:readline'
createInterface({ input: process.stdin }).on('line', (line) => {
    const { id, method, params } = JSON.parse(line)
    const read = method === 'usage.read' && JSON.stringify(params) === '{}' && process.env.CLIMANAGER_APP_VERSION === '1.65.0'
    console.log(JSON.stringify(read ? { id, result: ${JSON.stringify(result)} } : { id, error: { message: 'unknown' } }))
})`
    }), { run: true, appVersion: '1.65.0' })
    const valid = await check(response([{ label: 'Private label', usedPercent: 24, resetsAt: null }]))
    assert.ok(valid.some((r) => r.level === 'pass' && /usage.read/.test(r.what)))
    assert.doesNotMatch(JSON.stringify(valid), /Private label/)
    assert.ok(!levels(await check({ readAt, services: [] })).includes('fail'))
    for (const result of [{ readAt: 'invalid', services: [] }, response([{ label: 'Day', usedPercent: -1, resetsAt: null }])]) {
        assert.ok((await check(result)).some((r) => r.level === 'fail' && /usage.read/.test(r.what)))
    }
})
