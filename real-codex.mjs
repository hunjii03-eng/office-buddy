// Runs the real Codex CLI against a scripted stand-in for the model, in a throwaway
// CODEX_HOME, and checks what the office shows. No account or API key is used.
// Usage: node real-codex.mjs <path to the codex binary>
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import rl from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BIN = process.argv[2]
const isWindows = process.platform === 'win32'
const app = join(import.meta.dirname, 'office-buddy-codex')
const L = realpathSync(mkdtempSync(join(tmpdir(), 'office-lab-')))
const dir = name => { const path = join(L, name); mkdirSync(path); return path }
const home = dir('home'), codexHome = dir('codex'), ws = dir('ws')
writeFileSync(join(ws, 'a.txt'), 'hello\n')
writeFileSync(join(codexHome, 'config.toml'), `model = "gpt-5.5"
model_provider = "mock"
approval_policy = "never"
sandbox_mode = "danger-full-access"
[model_providers.mock]
name = "mock"
base_url = "http://127.0.0.1:4700/v1"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0
supports_websockets = false
`)
const env = { ...process.env, CODEX_HOME: codexHome, USERPROFILE: home, HOME: home }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const pause = seconds => (isWindows ? `Start-Sleep ${seconds}` : `sleep ${seconds}`)
const make = name => (isWindows ? `New-Item ${name} -Force` : `touch ${name}`)

// Stand-in for the model
let steps = [], childSteps = [], n = 0, cn = 0, main
http.createServer((q, r) => { q.resume().on('end', () => {
  if (q.method === 'GET') { r.writeHead(200, { 'content-type': 'application/json' }).end('{"models":[],"data":[]}'); return }
  const who = q.headers['thread-id']
  main ??= who
  const isChild = who !== main
  const list = isChild ? childSteps : steps
  const it = list[Math.min(isChild ? cn++ : n++, list.length - 1)]
  if (it === '429') { r.writeHead(429, { 'content-type': 'application/json' }).end('{"error":{"type":"usage_limit_reached","message":"limit","plan_type":"plus","resets_at":1999999999}}'); return }
  if (it === '400') { r.writeHead(400, { 'content-type': 'application/json' }).end('{"error":{"message":"mock failure","type":"invalid_request_error"}}'); return }
  r.writeHead(200, { 'content-type': 'text/event-stream' })
  const s = o => r.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`)
  s({ type: 'response.created', response: { id: 'r' } })
  it.forEach((item, i) => s({ type: 'response.output_item.done', output_index: i, item }))
  s({ type: 'response.completed', response: { id: 'r', output: [], usage: { input_tokens: 1, input_tokens_details: null, output_tokens: 1, output_tokens_details: null, total_tokens: 2 } } })
  r.end()
}) }).listen(4700, '127.0.0.1')
const script = (x, child = []) => { steps = x; childSteps = child; n = 0; cn = 0; main = undefined }
const say = (t, phase = 'commentary') => ({ type: 'message', role: 'assistant', phase, content: [{ type: 'output_text', text: t }] })
const run = (cmd, id) => ({ type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd }), call_id: id })
const team = (name, args, id) => ({ type: 'function_call', namespace: 'collaboration', name, arguments: JSON.stringify(args), call_id: id })
const DONE = [say('Done.', 'final_answer')]

const install = (...flag) => spawnSync(process.execPath, ['--no-warnings', 'install.mjs', ...flag], { cwd: app, env, encoding: 'utf8' })
console.log('platform', process.platform, process.arch, 'node', process.version, spawnSync(BIN, ['--version'], { env, encoding: 'utf8', shell: false }).stdout?.trim())
const first = install(); if (first.status !== 0) { console.log(first); process.exit(1) }
const srv = spawn(process.execPath, ['--no-warnings', 'server.mjs'], { cwd: app, env })
srv.stderr.on('data', d => console.log('SRVERR', '' + d))
const url = await new Promise(r => srv.stdout.once('data', d => r(('' + d).match(/http\S+/)[0])))
let seen = []
;(async () => {
  const r = await fetch(url.replace('/?', '/stream?') + '&lang=en'); let b = ''
  for await (const c of r.body) { b += Buffer.from(c).toString(); let i
    while ((i = b.indexOf('\n\n')) >= 0) {
      const j = JSON.parse(b.slice(6, i)); b = b.slice(i + 2)
      const text = [...j.svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' / ')
      seen.push({ headline: j.headline, text, log: j.log }); console.log('   ', j.headline, '|', j.log.at(-1) ?? '')
    } }
})().catch(() => {})

const p = spawn(BIN, ['-c', 'features.multi_agent_v2=true', 'app-server'], { cwd: ws, env, stdio: ['pipe', 'pipe', 'pipe'] })
p.stderr.on('data', d => { if (/panic/i.test('' + d)) console.log('APPERR', ('' + d).slice(0, 300)) })
let id = 0, onReq = () => {}, done = () => {}, mainThread
const wait = new Map()
rl.createInterface({ input: p.stdout }).on('line', l => { let j; try { j = JSON.parse(l) } catch { return }
  if (j.method && j.id !== undefined) { onReq(j); return }
  if (j.method === 'turn/completed' && j.params.threadId === mainThread) done(j.params)
  if (wait.has(j.id)) { wait.get(j.id)(j); wait.delete(j.id) } })
const send = o => p.stdin.write(JSON.stringify(o) + '\n')
const call = (method, params) => Promise.race([new Promise(r => { const k = ++id; wait.set(k, r); send({ id: k, method, params }) }), sleep(60000).then(() => ({ timeout: method }))])
await call('initialize', { clientInfo: { name: 'lab', version: '1' }, capabilities: { experimentalApi: true } })
send({ method: 'initialized' })
const list = async () => (await call('hooks/list', { cwds: [ws] })).result.data[0]

let failed = 0
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail) }
const h = await list()
check('12 hooks are found and untrusted', h.hooks.length === 12 && h.hooks.every(x => x.trustStatus === 'untrusted'), JSON.stringify(h).slice(0, 400))
await call('config/batchWrite', { edits: [{ keyPath: 'hooks.state', value: Object.fromEntries(h.hooks.map(x => [x.key, { trusted_hash: x.currentHash }])), mergeStrategy: 'upsert' }] })
check('hooks become trusted', (await list()).hooks.every(x => x.trustStatus === 'trusted'))

const turn = async (name, st, { policy = 'never', act, child, request } = {}) => {
  console.log('\n##', name); script(st, child); seen = []
  onReq = request ?? (() => {})
  const th = await call('thread/start', { cwd: ws, approvalPolicy: policy, sandbox: policy === 'never' ? 'danger-full-access' : 'read-only' })
  mainThread = th.result?.thread?.id
  const fin = new Promise(r => { done = r })
  const tn = await call('turn/start', { threadId: mainThread, input: [{ type: 'text', text: name }] })
  if (act) await act(mainThread, tn.result?.turn?.id)
  const f = await Promise.race([fin, sleep(90000).then(() => null)])
  await sleep(2500)
  return f?.turn?.status
}
// The headlines must appear in this order
const order = (...want) => { let at = 0; for (const s of seen) if (s.headline === want[at]) at++; return at === want.length }
const trace = () => JSON.stringify(seen.map(s => [s.headline, s.log.at(-1)]))
const lastLog = () => seen.at(-1)?.log ?? []
const reply = (j, decision) => send({ id: j.id, result: { decision } })

await turn('work', [[say('Reading first.'), run('cat a.txt', 'c1')], [{ type: 'web_search_call', id: 'w1', status: 'completed', action: { type: 'search', query: 'codex pets' } }, run(isWindows ? 'rg hello' : 'grep hello a.txt', 'c2')], [{ type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch\n*** Add File: made.txt\n+hi\n*** End Patch', call_id: 'c3' }], [run('npm --version', 'c4')], DONE])
check('work', order('Reading a file', 'Looking things up', 'Searching the files', 'Editing a file', 'Running a command', 'Your report is ready') && existsSync(join(ws, 'made.txt')), trace())

await turn('approve', [[run(`${make('ok.txt')}; ${pause(1)}`, 'a1')], DONE], { policy: 'untrusted', request: async j => { await sleep(10000); reply(j, 'accept') } })
check('approve', order('Needs your approval', 'Your report is ready') && seen.some(s => s.text.includes('If you approved it')), trace())

let asked = 0
await turn('decline then go on', [[run(make('no.txt'), 'd1')], [run('cat a.txt', 'd2')], DONE], { policy: 'untrusted', request: j => reply(j, ++asked === 1 ? 'decline' : 'accept') })
check('declined tool does not come back', order('Needs your approval', 'Working out the next step', 'Reading a file', 'Your report is ready') && seen.filter(s => s.headline === 'Running a command').length <= 1 && lastLog()[0]?.startsWith('✗') && !existsSync(join(ws, 'no.txt')), trace())

await turn('interrupt', [[run(pause(40), 'h1')], DONE], { act: async (a, b) => { await sleep(7000); await call('turn/interrupt', { threadId: a, turnId: b }) } })
check('interrupt', seen.at(-1)?.headline === 'Stopped working' && lastLog().every(l => !l.startsWith('…')), trace())

await turn('limit', ['429']); check('usage limit', seen.at(-1)?.headline === 'Out of tokens, gone home', trace())
await turn('error', ['400']); check('other failure', seen.at(-1)?.headline === 'Stopped because of a problem' || /problem/i.test(seen.at(-1)?.headline ?? ''), trace())

await turn('teammate', [[team('spawn_agent', { task_name: 'helper', message: 'read a.txt' }, 's1')], [team('wait_agent', { timeout_ms: 30000 }, 's2')], [run('cat a.txt', 's3')], DONE], { child: [[run(pause(3), 'k1')], DONE] })
check('teammate', order('Handing work to a teammate', 'Waiting for a teammate', 'Reading a file', 'Your report is ready') && !trace().includes('spawn_agent'), trace())
p.kill()

console.log('\n## codex exec'); script([[run('cat a.txt', 'e1')], DONE]); seen = []
const code = await new Promise(r => { const c = spawn(BIN, ['exec', '--skip-git-repo-check', 'read the file'], { cwd: ws, env, stdio: 'ignore' }); c.on('close', r) })
await sleep(2500)
check('codex exec', code === 0 && order('Reading a file', 'Your report is ready'), code + trace())
check('uninstall', install('--uninstall').status === 0)
srv.kill()
console.log(failed === 0 ? '\nALL PASS' : `\n${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
