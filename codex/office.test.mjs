import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { INITIAL_STATE, outfitFor, reduce } from './reducer.mjs'
import { wrapText } from './scene.ts'
import { activityOf } from './tools.mjs'
import { eventOfLine, followTranscript, isTranscript } from './transcript.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const run = events => events.reduce(reduce, INITIAL_STATE)
const bash = command => activityOf({ tool_name: 'Bash', tool_input: { command } })
const START = { hook_event_name: 'UserPromptSubmit', session_id: 's', turn_id: 't', prompt: 'hi', model: 'gpt-5.5' }
const tool = (hook_event_name, command, id = 'c1') => ({ hook_event_name, session_id: 's', turn_id: 't', tool_name: 'Bash', tool_input: { command }, tool_use_id: id })
const line = payload => JSON.stringify({ type: 'event_msg', payload })

describe('도구를 장면으로 바꾸기', () => {
  test('셸 명령이 하는 일에 따라 자리가 다르다', () => {
    const cases = [
      ['cat src/a.ts', 'archive', 'a.ts'],
      ["cd app && sed -n '1,20p' src/b.rs", 'archive', 'b.rs'],
      ['Get-Content .\\c.txt', 'archive', 'c.txt'],
      ['rg -n "hello world" src', 'archive', 'hello world'],
      ['curl -s https://example.com/x', 'library', 'example.com'],
      ['npm test', 'server', 'npm test'],
      ['/usr/bin/git status', 'server', 'git status'],
      ['cat a.txt > b.txt', 'server', 'cat'],
      ["sed -i 's/a/b/' x", 'server', 'sed'],
      ['', 'server', ''],
    ]
    for (const [command, station, tag] of cases) assert.deepEqual([bash(command).station, bash(command).tag], [station, tag], command)
  })

  test('명령에 든 비밀 값은 보여 주지 않는다', () => {
    for (const command of ['TOKEN=abc123 deploy --key=SECRET', 'deploy SECRET_99', '$env:KEY="SECRET"; npm publish', 'mysql -pSECRET']) {
      assert.doesNotMatch(JSON.stringify(bash(command)), /abc123|SECRET/, command)
    }
  })

  test('패치는 첫 파일 이름을 보여 준다', () => {
    const activity = activityOf({ tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: src/x.ts\n@@\n*** End Patch' } })
    assert.deepEqual([activity.station, activity.tag], ['workshop', 'x.ts'])
  })

  test('하위 에이전트 도구는 묶음 이름이 붙어도 알아본다', () => {
    const activity = activityOf({ tool_name: 'collaborationspawn_agent', tool_input: { task_name: 'helper', message: 'x' } })
    assert.deepEqual([activity.station, activity.mode, activity.tag], ['meeting', 'delegate', 'helper'])
    assert.equal(activityOf({ tool_name: 'collaborationsend_message', tool_input: { target: '/root/helper' } }).tag, 'helper')
    assert.equal(activityOf({ tool_name: 'collaborationwait_agent' }).headline, '동료의 답을 기다리고 있어요')
    for (const name of ['wait_agent', 'list_agents', 'interrupt_agent']) assert.equal(activityOf({ tool_name: `collaboration${name}` }).mode, 'think')
  })

  test('이상한 도구 이름과 입력에도 멈추지 않는다', () => {
    for (const tool_name of ['constructor', '__proto__', '', undefined, 'mcp__a__b']) assert.equal(typeof activityOf({ tool_name, tool_input: null }).station, 'string')
  })
})

describe('상태', () => {
  test('요청부터 보고서까지 이어진다', () => {
    const working = run([START, tool('PreToolUse', 'cat a.txt')])
    assert.equal(working.scene.station, 'archive')
    const back = reduce(working, tool('PostToolUse', 'cat a.txt'))
    assert.equal(back.scene.isCarrying, true)
    assert.equal(back.scene.say, '가져온 자료: a.txt')
    const done = reduce(back, { hook_event_name: 'Stop', session_id: 's', turn_id: 't', last_assistant_message: '끝' })
    assert.deepEqual([done.scene.mode, done.scene.say, done.isWorking], ['report', '끝', false])
  })

  test('중간 설명은 다음 도구의 말풍선이 된다', () => {
    const state = run([START, { hook_event_name: 'OfficeNarration', turn_id: 't', text: '먼저 파일을 볼게요' }, tool('PreToolUse', 'cat a.txt')])
    assert.equal(state.scene.say, '먼저 파일을 볼게요')
  })

  test('웹 검색은 도서관으로 갔다가 자료를 들고 온다', () => {
    const there = run([START, { hook_event_name: 'OfficeWebSearch', turn_id: 't', query: 'pets', url: '' }])
    assert.deepEqual([there.scene.station, there.scene.tag], ['library', 'pets'])
    const back = reduce(there, { hook_event_name: 'OfficeWebReturn', turn_id: 't' })
    assert.deepEqual([back.scene.station, back.scene.isCarrying], ['desk', true])
  })

  test('한도를 넘으면 퇴근하고 다른 오류는 멈춘다', () => {
    const modeOf = kind => run([START, { hook_event_name: 'OfficeTaskError', turn_id: 't', kind }]).scene.mode
    assert.equal(modeOf('usage_limit_exceeded'), 'home')
    assert.equal(modeOf('server_overloaded'), 'error')
  })

  test('끝난 뒤의 세션 종료는 보고서를 지우지 않고, 일하는 중이면 퇴근한다', () => {
    const END = { hook_event_name: 'SessionEnd', session_id: 's' }
    assert.equal(run([START, { hook_event_name: 'Stop', session_id: 's', turn_id: 't' }, END]).scene.mode, 'report')
    assert.equal(run([START, END]).scene.mode, 'home')
  })

  test('다른 세션, 지나간 요청, 하위 작업자의 소식은 무시한다', () => {
    const state = run([START, tool('PreToolUse', 'npm test')])
    assert.equal(reduce(state, { ...tool('PreToolUse', 'cat a', 'x'), session_id: 'other' }), state)
    assert.equal(reduce(state, { ...tool('PreToolUse', 'cat a', 'x'), agent_id: 'sub' }), state)
    const next = reduce(state, { ...START, turn_id: 't2' })
    assert.equal(reduce(next, { hook_event_name: 'Stop', session_id: 's', turn_id: 't' }), next)
    assert.equal(reduce(next, { hook_event_name: 'OfficeNarration', turn_id: 't', text: '늦은 말' }), next)
  })

  test('동시에 돌던 도구가 남으면 그 장면을 보여 준다', () => {
    const state = run([START, tool('PreToolUse', 'npm test', 'a'), tool('PreToolUse', 'cat b.txt', 'b'), tool('PostToolUse', 'cat b.txt', 'b')])
    assert.equal(state.scene.station, 'server')
  })

  test('거절된 도구는 다음 도구가 끝난 뒤에 다시 나타나지 않는다', () => {
    const declined = { hook_event_name: 'OfficeToolEnded', turn_id: 't', tool_use_id: 'a' }
    const ask = { ...tool('PermissionRequest', 'npm test', 'a') }
    const after = run([START, tool('PreToolUse', 'npm test', 'a'), ask, declined])
    assert.deepEqual([after.scene.mode, after.running.length, after.log.at(-1)[0]], ['think', 0, '✗'])
    const next = [tool('PreToolUse', 'cat b.txt', 'b'), tool('PostToolUse', 'cat b.txt', 'b')].reduce(reduce, after)
    assert.equal(next.scene.headline, '자료를 들고 돌아오고 있어요')
    assert.equal(reduce(next, { ...declined, tool_use_id: 'b' }), next)
    assert.equal(reduce(after, { ...declined, turn_id: 'old' }), after)
  })

  test('확인을 기다린 지 오래되면 이미 실행 중일 수 있다고 알린다', () => {
    const maybe = { hook_event_name: 'OfficeMaybeApproved', turn_id: 't' }
    const asking = run([START, tool('PreToolUse', 'npm test', 'a'), tool('PermissionRequest', 'npm test', 'a')])
    assert.deepEqual([reduce(asking, maybe).scene.mode, reduce(asking, maybe).scene.say], ['ask', '승인했다면 지금 실행하고 있어요'])
    const done = reduce(asking, tool('PostToolUse', 'npm test', 'a'))
    assert.equal(reduce(done, maybe), done)
  })

  test('중단하거나 실패하면 돌던 도구는 진행 중으로 남지 않는다', () => {
    for (const end of [{ hook_event_name: 'Interrupt', session_id: 's', turn_id: 't' }, { hook_event_name: 'OfficeAborted', turn_id: 't' }, { hook_event_name: 'OfficeTaskError', turn_id: 't', kind: 'other' }]) {
      assert.deepEqual(run([START, tool('PreToolUse', 'npm test'), end]).log.map(text => text[0]), ['✗'])
    }
  })

  test('작은 모델은 편한 옷을 입는다', () => {
    assert.equal(outfitFor('gpt-5.5'), 'suit')
    assert.equal(outfitFor('gpt-5.4-mini'), 'casual')
  })
})

describe('기록 파일', () => {
  test('웹 검색, 중간 설명, 실패만 읽는다', () => {
    const item = value => line({ type: 'item_completed', turn_id: 't', item: value })
    assert.equal(eventOfLine(item({ type: 'WebSearch', query: 'q', action: { type: 'search' } })).query, 'q')
    assert.equal(eventOfLine(item({ type: 'AgentMessage', phase: 'commentary', content: [{ type: 'Text', text: '설명' }] })).text, '설명')
    assert.equal(eventOfLine(line({ type: 'task_complete', turn_id: 't', error: { codex_error_info: 'usage_limit_exceeded' } })).kind, 'usage_limit_exceeded')
    assert.equal(eventOfLine(line({ type: 'task_complete', turn_id: 't', error: { codex_error_info: { http_connection_failed: {} } } })).kind, 'http_connection_failed')
    assert.equal(eventOfLine(line({ type: 'turn_aborted', turn_id: 't', reason: 'interrupted' })).hook_event_name, 'OfficeAborted')
    assert.equal(eventOfLine(line({ type: 'task_complete', turn_id: 't' })), null)
  })

  test('도구가 끝난 기록을 읽되, 계속 도는 명령은 끝난 것으로 보지 않는다', () => {
    const output = text => eventOfLine(JSON.stringify({ type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: text, internal_chat_message_metadata_passthrough: { turn_id: 't' } } }))
    assert.deepEqual(output('Rejected("rejected by user")'), { hook_event_name: 'OfficeToolEnded', tool_use_id: 'c1', turn_id: 't' })
    assert.equal(output('Process running with session ID 3'), null)
    assert.equal(eventOfLine(JSON.stringify({ type: 'response_item', payload: { type: 'reasoning', summary: ['속생각'] } })), null)
  })

  test('모델의 내부 추론은 읽지 않는다', () => {
    assert.equal(eventOfLine(line({ type: 'item_completed', turn_id: 't', item: { type: 'Reasoning', summary_text: ['속생각'] } })), null)
    assert.equal(eventOfLine(line({ type: 'agent_reasoning', text: '속생각' })), null)
    assert.equal(eventOfLine(line({ type: 'item_completed', turn_id: 't', item: { type: 'AgentMessage', phase: 'final_answer', content: [{ text: '답' }] } })), null)
  })

  test('새로 붙은 줄만 읽고, 덜 쓰인 줄과 깨진 줄을 견딘다', () => {
    const folder = mkdtempSync(join(tmpdir(), 'office-codex-'))
    const path = join(folder, 'rollout-x.jsonl')
    const narration = text => line({ type: 'item_completed', turn_id: 't', item: { type: 'AgentMessage', phase: 'commentary', content: [{ text }] } })
    writeFileSync(path, `${narration('옛말')}\n`)
    const drain = followTranscript(path)
    assert.deepEqual(drain(), [])
    const whole = Buffer.from(`${narration('새말')}\n`)
    appendFileSync(path, whole.subarray(0, whole.length - 12))
    assert.deepEqual(drain(), [])
    appendFileSync(path, whole.subarray(whole.length - 12))
    appendFileSync(path, '{broken\n')
    assert.deepEqual(drain().map(event => event.text), ['새말'])
    rmSync(folder, { recursive: true })
    assert.deepEqual(drain(), [])
  })

  test('Codex 기록 파일이 아니면 열지 않는다', () => {
    assert.equal(isTranscript('C:\\x\\rollout-2026-a.jsonl'), true)
    for (const path of ['/etc/passwd', 'C:\\x\\secret.jsonl', null, 3]) assert.equal(isTranscript(path), false)
  })
})

test('영어 낱말은 중간에서 끊지 않는다', () => {
  const lines = wrapText('I will read the file to see what it says.', 22, 3)
  assert.equal(lines.join('|'), 'I will read the file to see what it|says.')
  assert.equal(wrapText('가'.repeat(50), 22, 3).length, 3)
  assert.equal(wrapText('x'.repeat(90), 22, 3).length, 3)
})

describe('설치', () => {
  const install = (home, ...args) => spawnSync(process.execPath, ['--no-warnings', join(root, 'install.mjs'), ...args], { env: { ...process.env, CODEX_HOME: home }, encoding: 'utf8' })
  const fresh = () => mkdtempSync(join(tmpdir(), 'office-codex-'))

  test('다른 훅을 지우지 않고, 두 번 설치해도 한 번만 들어가고, 깨끗이 빠진다', () => {
    const home = fresh()
    const path = join(home, 'hooks.json')
    const mine = { description: 'mine', hooks: { Stop: [{ matcher: 'x', hooks: [{ type: 'command', command: 'echo mine' }] }] } }
    writeFileSync(path, `\uFEFF${JSON.stringify(mine)}`)
    install(home)
    install(home)
    const installed = JSON.parse(readFileSync(path, 'utf8'))
    assert.equal(installed.hooks.Stop.length, 2)
    assert.equal(installed.hooks.PreToolUse.length, 1)
    install(home, '--uninstall')
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), mine)
    rmSync(home, { recursive: true })
  })

  test('읽을 수 없는 파일은 건드리지 않는다', () => {
    const home = fresh()
    const path = join(home, 'hooks.json')
    for (const text of ['{broken', '[]', '{"hooks":[]}', '{"hooks":{"Stop":{}}}']) {
      writeFileSync(path, text)
      assert.equal(install(home).status, 1)
      assert.equal(readFileSync(path, 'utf8'), text)
    }
    rmSync(home, { recursive: true })
  })

  test('설치한 적이 없으면 지울 때 아무것도 만들지 않는다', () => {
    const home = fresh()
    assert.equal(install(home, '--uninstall').status, 0)
    assert.equal(existsSync(join(home, 'hooks.json')), false)
    rmSync(home, { recursive: true })
  })
})

describe('서버', () => {
  const home = mkdtempSync(join(tmpdir(), 'office-codex-'))
  const env = { ...process.env, USERPROFILE: home, HOME: home }
  const HOST = '127.0.0.1:4591'
  let server
  let token

  const request = (method, path, { headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: 4591, method, path, headers: { Host: HOST, ...headers } }, res => {
      const chunks = []
      const isStream = res.headers['content-type'] === 'text/event-stream'
      res.on('data', chunk => {
        chunks.push(chunk)
        if (isStream) {
          res.destroy()
          resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') })
        }
      })
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end(body)
  })
  const post = (event, headers = { 'X-Office-Token': token }) => request('POST', '/event', { headers, body: typeof event === 'string' ? event : JSON.stringify(event) })
  const headline = async () => JSON.parse((await request('GET', `/stream?t=${token}&lang=en`)).text.replace(/^data: /, '')).headline

  before(async () => {
    server = spawn(process.execPath, ['--no-warnings', join(root, 'server.mjs')], { env, stdio: 'pipe' })
    await new Promise(resolve => server.stdout.once('data', resolve))
    token = readFileSync(join(home, '.office-buddy-codex', 'token'), 'utf8').trim()
  })
  after(() => {
    server.kill()
    rmSync(home, { recursive: true, force: true })
  })

  test('토큰이나 Host가 틀리면 막는다', async () => {
    assert.equal((await request('GET', '/')).status, 401)
    assert.equal((await post('{}', {})).status, 401)
    assert.equal((await request('GET', `/?t=${token}`, { headers: { Host: 'evil.example:4591' } })).status, 403)
  })

  test('잘못된 내용을 받아도 계속 돈다', async () => {
    for (const body of ['nope', '[]', 'null', '1']) assert.equal((await post(body)).status, 400)
    assert.equal((await post({ hook_event_name: 'Unknown' })).status, 204)
  })

  test('훅이 오지 않는 실패를 기록 파일에서 알아낸다', async () => {
    mkdirSync(join(home, 'sessions'))
    const path = join(home, 'sessions', 'rollout-1.jsonl')
    writeFileSync(path, '')
    await post({ ...START, transcript_path: path })
    assert.equal(await headline(), 'Reading your request')
    appendFileSync(path, `${line({ type: 'task_complete', turn_id: 't', error: { codex_error_info: 'usage_limit_exceeded' } })}\n`)
    await new Promise(resolve => setTimeout(resolve, 1000))
    assert.equal(await headline(), 'Out of tokens, gone home')
  })

  test('훅은 서버가 없거나 입력이 깨져도 조용히 성공한다', () => {
    for (const input of ['', 'broken', JSON.stringify(START)]) {
      const done = spawnSync(process.execPath, ['--no-warnings', join(root, 'forward.mjs')], { env: { ...env, USERPROFILE: tmpdir(), HOME: tmpdir() }, input, encoding: 'utf8' })
      assert.deepEqual([done.status, done.stdout, done.stderr], [0, '', ''])
    }
  })

  test('움직임 줄이기를 켠 사람에게 보여 줄 정지 그림을 함께 보낸다', async () => {
    const { svg } = JSON.parse((await request('GET', `/stream?t=${token}`)).text.replace(/^data: /, ''))
    const [moving, still] = svg.split('<g class="office-still" display="none">')
    assert.match(svg, /prefers-reduced-motion: reduce/)
    assert.match(moving, /<animate/)
    assert.doesNotMatch(still, /<animate|<set|opacity="0"/)
  })
})

// 잠들기와 게임은 시간을 줄인 서버를 따로 띄워서 확인한다
describe('할 일이 없으면 잔다', () => {
  const home = mkdtempSync(join(tmpdir(), 'office-sleep-'))
  const env = { ...process.env, USERPROFILE: home, HOME: home, OFFICE_PORT: '4691', OFFICE_SLEEP_MS: '600' }
  const HOST = '127.0.0.1:4691'
  let server
  let token
  const get = path => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: 4691, path, headers: { Host: HOST } }, res => {
      if (res.headers['content-type'] === 'text/event-stream') {
        res.once('data', chunk => { res.destroy(); resolve(chunk.toString('utf8')) })
        return
      }
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    req.on('error', reject)
    req.end()
  })
  const post = event => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: 4691, method: 'POST', path: '/event', headers: { Host: HOST, 'X-Office-Token': token } }, res => { res.resume(); res.on('end', resolve) })
    req.on('error', reject)
    req.end(JSON.stringify(event))
  })
  const frame = async () => JSON.parse((await get(`/stream?t=${token}&lang=en`)).replace(/^data: /, ''))
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

  before(async () => {
    server = spawn(process.execPath, ['--no-warnings', join(root, 'server.mjs')], { env, stdio: 'pipe' })
    await new Promise(resolve => server.stdout.once('data', resolve))
    token = readFileSync(join(home, '.office-buddy-codex', 'token'), 'utf8').trim()
  })
  after(() => {
    server.kill()
    rmSync(home, { recursive: true, force: true })
  })

  test('쉬다가 침대에서 자고, 새 요청이 오면 깨어 일하러 간다', async () => {
    const resting = await frame()
    assert.equal(resting.isAsleep, false)
    assert.match(resting.svg, />Online<\/text>/)
    assert.match(resting.gone.pill, />Offline<\/text>/)
    await wait(1100)
    const asleep = await frame()
    assert.equal(asleep.isAsleep, true)
    assert.match(asleep.svg, />Away<\/text>/)
    assert.equal(asleep.headline, 'Nothing to do, taking a nap')
    assert.equal(asleep.words.play, 'Play the rocket game while it sleeps')
    await post({ hook_event_name: 'UserPromptSubmit', session_id: 's', turn_id: 'w1', prompt: 'hi' })
    const awake = await frame()
    assert.equal(awake.isAsleep, false)
    assert.match(awake.svg, />Busy<\/text>/)
  })

  test('페이지에 Claude 버전과 같은 우주선 게임이 들어 있다', async () => {
    const page = await get(`/?t=${token}`)
    assert.equal(page.includes('const officeGame = { ...game, renderGame: gameScene.renderGame }'), true)
    assert.equal(page.includes('/* GAME */'), false)
    // 페이지의 게임 코드가 실제로 돌아가서 태양까지 가는 판을 그릴 수 있다
    const code = page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'))
    const officeGame = new Function(`${code}; return officeGame`)()
    let flight = officeGame.launch(officeGame.newGame(1))
    for (let i = 0; i < 60; i += 1) flight = officeGame.stepGame(flight)
    assert.equal(flight.status, 'flying')
    assert.equal(officeGame.renderGame(flight, 'en').source.includes('Passing the atmosphere'), true)
  })
})
