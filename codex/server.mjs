import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { stripTypeScriptTypes } from 'node:module'
import { fallAsleep, isResting, presenceDot, presencePill, renderScene } from './scene.ts'
import { pickLocale, systemLocale, translate, translateLogLine } from './i18n.ts'
import { INITIAL_STATE, markTakingLong, reduce } from './reducer.mjs'
import { ensureToken, isSameToken } from './token.mjs'
import { followTranscript, isTranscript } from './transcript.mjs'

const HOST = '127.0.0.1'
const PORT = Number(process.env.OFFICE_PORT) || 4591
const MAX_BODY = 5 * 1024 * 1024
const LONG_WAIT_MS = Number(process.env.OFFICE_LONG_WAIT_MS) || 60000
const POLL_MS = 400
const WEB_STAY_MS = 2500
const ASK_MS = Number(process.env.OFFICE_ASK_MS) || 8000
const OUR_HOSTS = [`${HOST}:${PORT}`, `localhost:${PORT}`]
// 게임은 브라우저에서 돈다. Claude 버전과 같은 규칙과 그림을 페이지에 넣는다
const gameScript = () => {
  if (typeof stripTypeScriptTypes !== 'function') return ''
  const nameOf = module => module.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
  const modules = ['i18n', 'game', 'game-scene'].map(module => {
    const code = stripTypeScriptTypes(readFileSync(new URL(`./${module}.ts`, import.meta.url), 'utf8'))
      .replace(/^import \{([^}]*)\} from '\.\/([\w-]+)(?:\.ts)?'/gm, (_, names, from) => `const {${names}} = ${nameOf(from)}`)
      .replace(/^export (?=\{)[^\n]*$/gm, '')
    const names = [...code.matchAll(/^export const (\w+)/gm)].map(match => match[1])

    return `const ${nameOf(module)} = (() => {\n${code.replace(/^export const /gm, 'const ')}\nreturn { ${names.join(', ')} }\n})()`
  })
  const script = `${modules.join('\n')}\nconst officeGame = { ...game, renderGame: gameScene.renderGame }`

  return /<\/script/i.test(script) ? '' : script
}
const PAGE = readFileSync(new URL('./index.html', import.meta.url), 'utf8').replace('/* GAME */', () => gameScript())
// 할 일 없이 이만큼 쉬면 침대에 가서 잔다
const SLEEP_AFTER_MS = Number(process.env.OFFICE_SLEEP_MS) || 60000
const REST_CHECK_MS = Math.min(10000, Math.max(50, SLEEP_AFTER_MS / 6))
const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'",
}
const token = ensureToken()

let state = INITIAL_STATE
let shownStation = state.scene.station
const viewers = new Set()
let longWaitTimer
let webTimer
let askTimer
let drain = null

// 보는 사람마다 언어가 다를 수 있어서 언어별로 그린다
const frameOf = (scene, locale) => {
  const drawn = renderScene(scene, locale)
  const payload = {
    svg: drawn.source,
    isAsleep: scene.mode === 'sleep',
    // 서버와 끊긴 뒤에는 새 그림을 받을 수 없으니 오프라인 표시를 미리 보내 둔다
    gone: { pill: presencePill('offline', locale), dot: presenceDot('offline') },
    words: Object.fromEntries([['play', '자는 동안 우주선 게임 하기'], ['stop', '게임 그만하기'], ['left', '← 왼쪽'], ['launch', '발사'], ['right', '오른쪽 →']].map(([key, text]) => [key, translate(locale, text)])),
    headline: translate(locale, scene.headline),
    log: state.log.map(line => translateLogLine(locale, line)),
    locale,
    title: translate(locale, 'Codex 사무실'),
    offline: translate(locale, '서버와 연결이 끊겼어요. 다시 연결하는 중이에요.'),
  }

  return `data: ${JSON.stringify(payload)}\n\n`
}

const localeOf = (url, req) =>
  pickLocale([...(url.searchParams.get('lang') ?? '').split(','), ...(req.headers['accept-language'] ?? '').split(',')])

const publish = () => {
  // 자리가 그대로면 말풍선만 바뀐 것이니 걷는 장면을 다시 틀지 않는다
  const scene = state.scene.station === shownStation ? { ...state.scene, from: state.scene.station } : state.scene
  shownStation = state.scene.station
  for (const viewer of viewers) viewer.res.write(frameOf(scene, viewer.locale))
}

// 책상에서 쉰 시간. 쉬는 중이 아니면 0으로 돌린다
let restedMs = 0
setInterval(() => {
  if (!isResting(state.scene)) {
    restedMs = 0

    return
  }
  restedMs += REST_CHECK_MS
  if (restedMs < SLEEP_AFTER_MS) return
  state = { ...state, scene: fallAsleep(state.scene) }
  publish()
}, REST_CHECK_MS).unref()

const watchLongWait = before => {
  if (state.isWorking && state.promptId === before.promptId && before.isWorking) return
  clearTimeout(longWaitTimer)
  if (!state.isWorking) return
  const { promptId } = state
  longWaitTimer = setTimeout(() => {
    const next = markTakingLong(state, promptId)
    if (next === state) return
    state = next
    publish()
  }, LONG_WAIT_MS)
}

const take = event => {
  const before = state
  const next = reduce(state, event)
  if (next === before) return
  state = next
  watchLongWait(before)
  if (event.hook_event_name !== 'OfficeNarration') clearTimeout(webTimer)
  if (event.hook_event_name === 'OfficeWebSearch') {
    // 웹 검색은 끝난 뒤에야 알 수 있어서, 잠시 머문 다음 자료를 들고 돌아오게 한다
    const { promptId } = state
    webTimer = setTimeout(() => take({ hook_event_name: 'OfficeWebReturn', turn_id: promptId }), WEB_STAY_MS)
  }
  if (event.hook_event_name === 'PermissionRequest') {
    const { promptId } = state
    clearTimeout(askTimer)
    askTimer = setTimeout(() => take({ hook_event_name: 'OfficeMaybeApproved', turn_id: promptId }), ASK_MS)
  }
  if (next.scene !== before.scene || next.log !== before.log) publish()
}

const drainTranscript = () => {
  if (!state.isWorking || !drain) return
  for (const event of drain()) take(event)
}

// 훅으로 오지 않는 소식을 기록 파일에서 읽는다
setInterval(drainTranscript, POLL_MS).unref()

const receive = (req, res) => {
  const chunks = []
  let size = 0
  req.on('data', chunk => {
    size += chunk.length
    if (size <= MAX_BODY) chunks.push(chunk)
  })
  req.on('end', () => {
    if (size > MAX_BODY) {
      res.writeHead(413).end()
      return
    }
    try {
      const event = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (event === null || typeof event !== 'object' || Array.isArray(event)) throw new Error('not an event')
      // 기록 파일에 먼저 남은 설명을 반영한 다음 도구 장면으로 넘어간다
      drainTranscript()
      const isNewTurn = event.hook_event_name === 'UserPromptSubmit' && !event.agent_id && !(state.isWorking && event.turn_id === state.promptId)
      if (isNewTurn) drain = isTranscript(event.transcript_path) ? followTranscript(event.transcript_path) : null
      take(event)
      res.writeHead(204).end()
    } catch {
      res.writeHead(400).end()
    }
  })
}

const server = createServer((req, res) => {
  // Host를 확인해서 다른 사이트가 주소를 바꿔치기(DNS 리바인딩)해 읽어 가지 못하게 한다
  if (!OUR_HOSTS.includes(req.headers.host)) {
    res.writeHead(403).end()
    return
  }

  const url = new URL(req.url, `http://${HOST}:${PORT}`)

  if (req.method === 'POST' && url.pathname === '/event') {
    if (!isSameToken(req.headers['x-office-token'], token)) {
      res.writeHead(401).end()
      return
    }
    receive(req, res)
    return
  }

  if (req.method !== 'GET' || (url.pathname !== '/' && url.pathname !== '/stream')) {
    res.writeHead(404).end()
    return
  }

  if (!isSameToken(url.searchParams.get('t'), token)) {
    res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }).end(translate(localeOf(url, req), '서버를 켤 때 나온 주소로 열어 주세요.'))
    return
  }

  if (url.pathname === '/') {
    res.writeHead(200, PAGE_HEADERS).end(PAGE)
    return
  }

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
  const viewer = { res, locale: localeOf(url, req) }
  res.write(frameOf({ ...state.scene, from: state.scene.station }, viewer.locale))
  viewers.add(viewer)
  req.on('close', () => viewers.delete(viewer))
})

server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? translate(systemLocale(), `포트 ${PORT}을(를) 이미 쓰고 있어요. 이미 켜져 있는지 확인해 주세요.`) : error.message)
  process.exit(1)
})

server.listen(PORT, HOST, () => console.log(translate(systemLocale(), `사무실: http://${HOST}:${PORT}/?t=${token}`)))
