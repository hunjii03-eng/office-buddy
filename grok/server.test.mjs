import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
// 실제 홈 폴더의 토큰과 훅을 건드리지 않도록 임시 홈에서 돌린다
const home = mkdtempSync(join(tmpdir(), 'office-buddy-'))
const LONG_WAIT_MS = 500
const env = { ...process.env, USERPROFILE: home, HOME: home, OFFICE_LONG_WAIT_MS: String(LONG_WAIT_MS) }
const HOST = '127.0.0.1:4590'
let server
let token

const request = (method, path, { headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: 4590, method, path, headers: { Host: HOST, ...headers } }, res => {
    const chunks = []
    if (res.headers['content-type'] === 'text/event-stream') {
      res.once('data', chunk => {
        res.destroy()
        resolve({ status: res.statusCode, text: chunk.toString('utf8') })
      })
      return
    }
    res.on('data', chunk => chunks.push(chunk))
    res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }))
  })
  req.on('error', reject)
  req.end(body)
})
const post = (body, headers = { 'X-Office-Token': token }) => request('POST', '/event', { headers, body })
const frame = async () => JSON.parse((await request('GET', `/stream?t=${token}`)).text.replace(/^data: /, ''))

before(async () => {
  server = spawn(process.execPath, ['--no-warnings', join(root, 'server.mjs')], { env, stdio: 'pipe' })
  await new Promise(resolve => server.stdout.once('data', resolve))
  token = readFileSync(join(home, '.office-buddy-grok', 'token'), 'utf8').trim()
})

after(() => {
  server.kill()
  rmSync(home, { recursive: true, force: true })
})

test('요청이 오래 걸리면 기다려 달라는 말을 보내고 끝나면 거둔다', async () => {
  const LINE = '잠시만 더 기다려주세요'
  const korean = async () => JSON.parse((await request('GET', `/stream?t=${token}&lang=ko`)).text.replace(/^data: /, '')).svg
  await post(JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'x', prompt_id: 'long-1' }))
  assert.equal((await korean()).includes(LINE), false)
  await new Promise(resolve => setTimeout(resolve, LONG_WAIT_MS + 300))
  assert.equal((await korean()).includes(LINE), true)
  await post(JSON.stringify({ hook_event_name: 'Stop', prompt_id: 'long-1' }))
  assert.equal((await korean()).includes(LINE), false)
})

test('토큰이 없으면 읽지도 쓰지도 못한다', async () => {
  assert.equal((await request('GET', '/')).status, 401)
  assert.equal((await request('GET', '/stream')).status, 401)
  assert.equal((await request('GET', '/?t=wrong')).status, 401)
  assert.equal((await post('{}', {})).status, 401)
  assert.equal((await post('{}', { 'X-Office-Token': 'wrong' })).status, 401)
})

test('다른 Host로 들어온 요청은 토큰이 맞아도 막는다', async () => {
  const headers = { Host: 'evil.example:4590' }
  assert.equal((await request('GET', `/?t=${token}`, { headers })).status, 403)
  assert.equal((await request('GET', `/stream?t=${token}`, { headers })).status, 403)
  assert.equal((await request('POST', '/event', { headers: { ...headers, 'X-Office-Token': token }, body: '{}' })).status, 403)
})

test('토큰이 맞으면 페이지와 스트림을 준다', async () => {
  const page = await request('GET', `/?t=${token}`)
  assert.equal(page.status, 200)
  assert.match(page.text, /Grok Office/)
  assert.match((await frame()).svg, /<svg/)
})

test('이상한 본문은 거부하고 서버는 계속 돈다', async () => {
  assert.equal((await post('{broken')).status, 400)
  assert.equal((await post('null')).status, 400)
  assert.equal((await post('1')).status, 400)
  assert.equal((await post('[]')).status, 400)
  assert.equal((await post(Buffer.alloc(5 * 1024 * 1024 + 10, 32))).status, 413)
  assert.equal((await post('{}')).status, 204)
})

test('보는 사람의 언어로 그리고 파일 이름과 요청 문구는 번역하지 않는다', async () => {
  const session = { sessionId: 'forward', session_id: 'forward' }
  await post(JSON.stringify({ hook_event_name: 'UserPromptSubmit', ...session, prompt: '로그인 고쳐줘', promptId: 'l1' }))
  await post(JSON.stringify({ hook_event_name: 'PreToolUse', ...session, toolName: 'read_file', toolInput: { target_file: 'src/로그인.ts' }, toolUseId: 'l2' }))
  const framed = async query => JSON.parse((await request('GET', `/stream?t=${token}${query}`)).text.replace(/^data: /, ''))
  const en = await framed('&lang=en-US,ko')
  assert.equal(en.locale, 'en')
  assert.equal(en.headline, 'Reading a file')
  assert.equal(en.title, 'Grok Office')
  assert.ok(en.log.includes('… Reading a file · 로그인.ts'))
  assert.ok(en.svg.includes('Reading a file'))
  assert.equal((await framed('&lang=ja-JP')).headline, 'ファイルを読んでいます')
  assert.equal((await framed('&lang=zh-Hans-CN')).headline, '正在读取文件')
  assert.equal((await framed('&lang=fr-CA')).headline, "Lecture d'un fichier")
  assert.equal((await framed('&lang=de')).headline, 'Lese eine Datei')
  assert.equal((await framed('&lang=es-419')).headline, 'Leyendo un archivo')
  assert.equal((await framed('&lang=ko-KR')).headline, '파일을 읽고 있어요')
  assert.equal((await framed('&lang=vi-VN,ja')).locale, 'ja', '없는 언어는 다음 후보로 넘어간다')
  assert.equal((await framed('&lang=vi-VN')).locale, 'en', '모두 없으면 영어로 보여 준다')
})

test('주소에 언어가 없으면 브라우저 헤더를 따르고, 토큰 오류 안내도 그 언어로 나온다', async () => {
  const stream = await request('GET', `/stream?t=${token}`, { headers: { 'Accept-Language': 'de-DE,de;q=0.9' } })
  assert.equal(JSON.parse(stream.text.replace(/^data: /, '')).locale, 'de')
  const denied = await request('GET', '/', { headers: { 'Accept-Language': 'en-GB' } })
  assert.equal(denied.text, 'Open the address shown when the server started.')
})

test('forward.mjs가 실제 형식의 이벤트를 전달해 장면이 바뀐다', async () => {
  const event = {
    hookEventName: 'pre_tool_use',
    hook_event_name: 'PreToolUse',
    sessionId: 'forward',
    toolName: 'search_replace',
    toolInput: { file_path: 'src/login.ts' },
    toolResult: 'x'.repeat(6 * 1024 * 1024),
    toolUseId: 'u1',
  }
  const ran = spawnSync(process.execPath, ['--no-warnings', join(root, 'forward.mjs')], { env, input: JSON.stringify(event), encoding: 'utf8' })
  assert.equal(ran.status, 0)
  assert.equal(ran.stdout, '')
  assert.equal((await request('GET', `/stream?t=${token}&lang=ko`)).text.includes('파일을 고치고 있어요'), true)
})

test('특수문자는 그림에 그대로 들어가지 않는다', async () => {
  const evil = '<img src=x onerror=alert(1)>'
  await post(JSON.stringify({ hook_event_name: 'UserPromptSubmit', sessionId: 'forward', prompt: evil, promptId: 'x' }))
  await post(JSON.stringify({ hook_event_name: 'PreToolUse', sessionId: 'forward', toolName: evil, toolInput: { description: evil } }))
  assert.equal((await frame()).svg.includes('<img'), false)
})

test('자리를 옮길 때만 걷고 자리가 그대로면 다시 걷지 않는다', async () => {
  const WALK = /type="translate" values="[^"]*" keyTimes="[^"]*" dur="[^"]*" fill="freeze"/
  const send = command => post(JSON.stringify({ hook_event_name: 'PreToolUse', sessionId: 'forward', toolName: 'run_terminal_command', toolInput: { command }, toolUseId: command }))
  await post(JSON.stringify({ hook_event_name: 'UserPromptSubmit', sessionId: 'forward', prompt: 'a', promptId: 'walk' }))

  const frames = []
  const res = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: 4590, path: `/stream?t=${token}`, headers: { Host: HOST } }, resolve).on('error', reject)
  })
  let buffer = ''
  const twoMore = new Promise(resolve => {
    res.on('data', chunk => {
      buffer += chunk.toString('utf8')
      const parts = buffer.split('\n\n')
      buffer = parts.pop()
      frames.push(...parts.map(part => JSON.parse(part.replace(/^data: /, ''))))
      if (frames.length >= 3) resolve()
    })
  })
  await send('walk-a')
  await send('walk-b')
  await twoMore
  res.destroy()

  assert.equal(WALK.test(frames[0].svg), false, '새 접속은 도착한 모습부터 보여 준다')
  assert.equal(WALK.test(frames[1].svg), true, '서버실로 옮길 때는 걷는다')
  assert.equal(WALK.test(frames[2].svg), false, '같은 자리에서 다른 명령을 실행하면 걷지 않는다')
})

test('서버가 꺼져 있거나 입력이 깨져도 forward.mjs는 조용히 성공한다', () => {
  const offHome = mkdtempSync(join(tmpdir(), 'office-buddy-off-'))
  const offEnv = { ...process.env, USERPROFILE: offHome, HOME: offHome }
  for (const input of ['{"hook_event_name":"Stop"}', '{broken', '']) {
    const ran = spawnSync(process.execPath, ['--no-warnings', join(root, 'forward.mjs')], { env: offEnv, input, encoding: 'utf8' })
    assert.equal(ran.status, 0)
    assert.equal(ran.stdout, '')
    assert.equal(ran.stderr, '')
  }
  rmSync(offHome, { recursive: true, force: true })
})

test('install.mjs가 15개 이벤트의 명령 훅을 만들고 지운다', () => {
  const run = args => spawnSync(process.execPath, ['--no-warnings', join(root, 'install.mjs'), ...args], { env, encoding: 'utf8' })
  assert.equal(run([]).status, 0)
  const file = join(home, '.grok', 'hooks', 'office-buddy.json')
  const config = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(Object.keys(config.hooks).length, 15)
  assert.ok(config.hooks.StopCancelled)
  for (const groups of Object.values(config.hooks)) {
    const [hook] = groups[0].hooks
    assert.equal(hook.type, 'command')
    assert.equal(hook.command.includes('\\'), false)
    if (process.platform === 'win32' && !root.includes(' ')) {
      assert.match(hook.command, /\/forward\.cmd$/)
      // Grok이 셸 없이 바로 실행하는 조건(소스의 is_shell_command)
      assert.equal(/[ |&;<>$]|^~/.test(hook.command), false)
      assert.equal(existsSync(hook.command), true)
    } else {
      assert.match(hook.command, /^node ".*\/forward\.mjs"$/)
    }
  }
  assert.equal(run(['--uninstall']).status, 0)
  assert.equal(existsSync(file), false)
})

test('움직임 줄이기를 켠 사람에게 보여 줄 정지 그림을 함께 보낸다', async () => {
  const { svg } = JSON.parse((await request('GET', `/stream?t=${token}`)).text.replace(/^data: /, ''))
  const [moving, still] = svg.split('<g class="office-still" display="none">')
  assert.match(svg, /prefers-reduced-motion: reduce/)
  assert.match(moving, /<animate/)
  assert.doesNotMatch(still, /<animate|<set|opacity="0"/)
})

// 잠들기와 게임은 시간을 줄인 서버를 따로 띄워서 확인한다
describe('할 일이 없으면 잔다', () => {
  const home = mkdtempSync(join(tmpdir(), 'office-sleep-'))
  const env = { ...process.env, USERPROFILE: home, HOME: home, OFFICE_PORT: '4690', OFFICE_SLEEP_MS: '600' }
  const HOST = '127.0.0.1:4690'
  let server
  let token
  const get = path => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: 4690, path, headers: { Host: HOST } }, res => {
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
    const req = http.request({ host: '127.0.0.1', port: 4690, method: 'POST', path: '/event', headers: { Host: HOST, 'X-Office-Token': token } }, res => { res.resume(); res.on('end', resolve) })
    req.on('error', reject)
    req.end(JSON.stringify(event))
  })
  const frame = async () => JSON.parse((await get(`/stream?t=${token}&lang=en`)).replace(/^data: /, ''))
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

  before(async () => {
    server = spawn(process.execPath, ['--no-warnings', join(root, 'server.mjs')], { env, stdio: 'pipe' })
    await new Promise(resolve => server.stdout.once('data', resolve))
    token = readFileSync(join(home, '.office-buddy-grok', 'token'), 'utf8').trim()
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
    await post({ hook_event_name: 'UserPromptSubmit', prompt: 'x', prompt_id: 'w1' })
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
