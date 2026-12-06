// The page itself. The office and the game come from hooks/, joined in front of this by build.mjs
const { INITIAL, activityFor, advance, renderScene } = scene
const { TICKS_PER_SECOND, launch, newGame, steer, stepGame, stopSteering } = game
const { renderGame } = gameScene

const TEXT = {
  en: {
    title: 'Claude loses its connection? Fly a rocket.',
    lead: 'The rest of the time, a small office shows what Claude Code is doing. Try both here, with nothing to install.',
    unplug: 'Cut the connection',
    officeHint: 'Pick a task, or just watch. This is a sample: no AI is running on this page.',
    left: '← Left', launch: 'Launch', right: 'Right →',
    reconnect: 'Reconnect and go back to the office',
    gameHint: 'Steer with ← → and launch with the space bar. On a phone, hold the left or right half of the picture.',
    appTitle: 'Keep it on your phone',
    appLead: 'Add it to your home screen and it opens like an app, even with no connection. When you open it offline, the game starts right away.',
    install: 'Install the app',
    appNote: 'Android: open the browser menu and choose Install app or Add to Home screen. iPhone: in Safari, tap Share, then Add to Home Screen.',
    installTitle: 'Use it in Claude Code',
    installLead: 'Type this in the Claude Code prompt:',
    copy: 'Copy', copied: 'Copied', copyFailed: 'Select it',
    installNote: 'The pictures and the game show in the Claude desktop app. In a terminal the panel is text only. It has a test ad slot that shows no real ads, and you can turn it off for free.',
    github: 'Full guide and source code on GitHub',
    about: 'Free and open source (MIT). An independent project, not made or endorsed by Anthropic.',
    online: 'Back in the office.',
    search: 'Search the web', read: 'Read a file', edit: 'Edit a file', run: 'Run a command', delegate: 'Ask a teammate', ask: 'Ask you', done: 'Hand in the report',
    say: {
      start: '"Make the pet wave when a task is done"',
      search: "I'll look up how others do this first.",
      read: "Now I'll check the current code.",
      edit: "I'll add the wave here.",
      run: "Let's see if the tests pass.",
      delegate: 'A teammate will check the other file.',
      ask: 'Should it wave once or twice?',
      done: 'The pet now waves when a task is done.',
    },
  },
  ko: {
    title: 'Claude의 인터넷이 끊기면, 로켓을 타러 가요.',
    lead: '평소에는 Claude Code가 하는 일을 작은 사무실에서 보여 줘요. 설치 없이 여기서 둘 다 해 볼 수 있어요.',
    unplug: '인터넷 끊어 보기',
    officeHint: '할 일을 골라 보거나 그냥 지켜보세요. 예시 화면이라 실제 AI가 움직이는 것은 아니에요.',
    left: '← 왼쪽', launch: '발사', right: '오른쪽 →',
    reconnect: '다시 연결하고 사무실로 가기',
    gameHint: '← →로 피하고 스페이스로 발사해요. 휴대폰에서는 그림의 왼쪽이나 오른쪽을 누르고 계세요.',
    appTitle: '휴대폰에 앱으로 두기',
    appLead: '홈 화면에 추가하면 앱처럼 열리고 인터넷이 없어도 돼요. 끊긴 채로 열면 바로 게임이 시작돼요.',
    install: '앱 설치하기',
    appNote: '안드로이드는 브라우저 메뉴에서 앱 설치나 홈 화면에 추가를, 아이폰은 Safari에서 공유, 홈 화면에 추가를 누르세요.',
    installTitle: 'Claude Code에서 쓰기',
    installLead: 'Claude Code 입력창에 이렇게 입력하세요.',
    copy: '복사', copied: '복사했어요', copyFailed: '직접 선택해 주세요',
    installNote: '그림과 게임은 Claude 데스크톱 앱에서 나와요. 터미널에서는 글로만 보여요. 시험용 광고 자리가 있지만 실제 광고는 없고, 무료로 끌 수 있어요.',
    github: 'GitHub에서 자세한 안내와 코드 보기',
    about: '무료 오픈소스(MIT)예요. Anthropic이 만들거나 보증한 것이 아닌 개인 프로젝트예요.',
    online: '사무실로 돌아왔어요.',
    search: '검색하기', read: '파일 읽기', edit: '파일 고치기', run: '명령 실행', delegate: '동료에게 맡기기', ask: '물어보기', done: '보고서 내기',
    say: {
      start: '"작업이 끝나면 펫이 손을 흔들게 해 줘"',
      search: '먼저 다른 예시를 찾아볼게요.',
      read: '지금 코드를 확인할게요.',
      edit: '여기에 손 흔드는 동작을 넣을게요.',
      run: '시험이 통과하는지 볼게요.',
      delegate: '다른 파일은 동료가 확인할 거예요.',
      ask: '한 번 흔들까요, 두 번 흔들까요?',
      done: '이제 작업이 끝나면 펫이 손을 흔들어요.',
    },
  },
}

const THINKING = { station: 'desk', mode: 'think', headline: '요청을 살펴보고 있어요', tag: '' }
const RETURNING = { station: 'desk', mode: 'think', headline: '자료를 들고 돌아오고 있어요', tag: '' }
const WRITING = { station: 'desk', mode: 'write', headline: '답변을 쓰고 있어요', tag: '' }
const REPORT = { station: 'front', mode: 'report', headline: '보고서를 가져왔어요', tag: '' }
const ACTIVITIES = {
  start: THINKING,
  search: activityFor('WebSearch', { query: 'pet wave animation' }),
  read: activityFor('Read', { file_path: 'pets.ts' }),
  edit: activityFor('Edit', { file_path: 'pets.ts' }),
  run: activityFor('Bash', { command: 'npm test' }),
  delegate: activityFor('Agent', { description: 'helper' }),
  ask: activityFor('AskUserQuestion', {}),
  write: WRITING,
  done: REPORT,
}
const BUTTONS = ['search', 'read', 'edit', 'run', 'delegate', 'ask', 'done']
const SAMPLE = ['start', 'search', 'return', 'read', 'return', 'edit', 'run', 'write', 'done']
const STEP_MS = 4200
const LONG_STEER_TICKS = 100000

const $ = id => document.getElementById(id)
const stage = $('stage')
// Storage can be blocked, and the page has to work without it
const recall = key => { try { return localStorage.getItem(key) } catch { return null } }
const remember = (key, value) => { try { localStorage.setItem(key, value) } catch {} }

const asked = new URLSearchParams(location.search).get('lang')
let locale = [asked, recall('lang'), (navigator.language || '').slice(0, 2)].find(one => one in TEXT) ?? 'en'
const t = key => TEXT[locale][key]

// Office
let office = { ...INITIAL, outfit: 'suit' }
let shown = 'start'
let turn = 0
let timer

const patchFor = name => {
  if (name === 'return') return { isCarrying: true, gathered: office.gathered + 1, say: `가져온 자료: ${office.tag}` }

  return { say: t('say')[name] ?? '' }
}
const drawOffice = () => {
  stage.innerHTML = renderScene(office, locale).source
}
const show = name => {
  // Papers brought back stay on the desk until the next request
  if (name === 'start') office = { ...office, gathered: 0 }
  office = advance(office, name === 'return' ? RETURNING : ACTIVITIES[name], patchFor(name))
  shown = name
  drawOffice()
}
const playSample = () => {
  show(SAMPLE[turn % SAMPLE.length])
  turn += 1
  clearTimeout(timer)
  timer = setTimeout(playSample, STEP_MS)
}
const pickTask = name => {
  show(name)
  turn = 0
  clearTimeout(timer)
  // Someone is choosing: leave the scene alone for a while, then go back to the sample
  timer = setTimeout(playSample, STEP_MS * 4)
}

// Game
let flight
let isPlaying = false
let last = 0
let owed = 0
let held = 0
let drawnAt = 0
let lastSpoken = ''
let isReallyOffline = false

const drawGame = () => {
  stage.innerHTML = renderGame(flight, locale).source
  stage.classList.toggle('flying', flight.status === 'flying')
  // Screen readers hear how a flight ends, not every frame
  const card = flight.status === 'flying' ? '' : [...stage.querySelectorAll('svg > text')].slice(-2).map(one => one.textContent).join('. ')
  if (card !== lastSpoken) $('spoken').textContent = card
  lastSpoken = card
}
const tick = now => {
  if (!isPlaying) return
  // A tab that was hidden must not catch up all at once
  owed = Math.min(owed + ((now - last) / 1000) * TICKS_PER_SECOND, 6)
  last = now
  const before = flight.status
  let moved = false
  while (owed >= 1) {
    if (held !== 0 && flight.steerTicks < 2) flight = steer(flight, held, LONG_STEER_TICKS)
    flight = stepGame(flight)
    owed -= 1
    moved = true
  }
  if (before === 'flying' && flight.status !== 'flying') {
    release()
    remember('best', String(flight.best))
  }
  const isStill = flight.status === 'waiting' || (flight.status !== 'flying' && flight.restTicks > 60)
  if (moved && !isStill && now - drawnAt > 15) {
    drawnAt = now
    drawGame()
  }
  requestAnimationFrame(tick)
}
const press = direction => {
  if (!isPlaying) return
  held = direction
  flight = steer(stopSteering(flight), direction, LONG_STEER_TICKS)
}
const release = () => {
  held = 0
  if (flight) flight = stopSteering(flight)
}
const fire = () => {
  if (!isPlaying || flight.status === 'flying') return
  flight = launch(flight)
  if (flight.status === 'flying') release()
  drawGame()
}
const enterGame = () => {
  if (isPlaying) return
  clearTimeout(timer)
  isPlaying = true
  flight = newGame(Date.now(), Number(recall('best')) || 0)
  owed = 0
  held = 0
  last = performance.now()
  stage.className = 'stage game'
  document.body.classList.add('playing')
  $('office').hidden = true
  $('game').hidden = false
  drawGame()
  stage.focus({ preventScroll: true })
  stage.scrollIntoView({ block: 'nearest' })
  requestAnimationFrame(tick)
}
const leaveGame = () => {
  if (!isPlaying) return
  isPlaying = false
  stage.className = 'stage office'
  document.body.classList.remove('playing')
  isReallyOffline = false
  $('office').hidden = false
  $('game').hidden = true
  $('spoken').textContent = t('online')
  turn = 0
  playSample()
  stage.focus({ preventScroll: true })
}

// Input
const SIDES = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }
addEventListener('keydown', event => {
  if (!isPlaying || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('select')) return
  if (event.code in SIDES) {
    event.preventDefault()
    if (!event.repeat) press(SIDES[event.code])
  }
  if (event.code === 'ArrowUp' || event.code === 'KeyW') {
    event.preventDefault()
    fire()
  }
  // Space still presses the button that has the focus
  if (event.code === 'Space' && !event.target.closest?.('button, a')) {
    event.preventDefault()
    if (!event.repeat) fire()
  }
})
addEventListener('keyup', event => {
  if (isPlaying && SIDES[event.code] === held) release()
})
addEventListener('blur', () => release())

const hold = (element, directionOf) => {
  element.addEventListener('pointerdown', event => {
    if (!isPlaying || event.button !== 0) return
    if (flight.status !== 'flying') return
    event.preventDefault()
    element.setPointerCapture?.(event.pointerId)
    press(directionOf(event))
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(name, () => isPlaying && release())
}
hold($('left'), () => -1)
hold($('right'), () => 1)
hold(stage, event => {
  const box = stage.getBoundingClientRect()

  return event.clientX < box.left + box.width / 2 ? -1 : 1
})
// The click that ends a crashed flight's steering must not start the next one
let downStatus = ''
stage.addEventListener('pointerdown', () => { downStatus = flight?.status ?? '' }, true)
stage.addEventListener('click', () => { if (isPlaying && downStatus !== 'flying') fire() })
$('launch').addEventListener('click', fire)
for (const [id, direction] of [['left', -1], ['right', 1]]) {
  $(id).addEventListener('contextmenu', event => event.preventDefault())
  // A key press on the button gives a click without a pointer
  $(id).addEventListener('click', event => { if (isPlaying && event.detail === 0) flight = steer(flight, direction) })
}
stage.addEventListener('contextmenu', event => { if (isPlaying) event.preventDefault() })
$('unplug').addEventListener('click', enterGame)
$('reconnect').addEventListener('click', leaveGame)
// Losing the real connection starts the real thing
addEventListener('offline', () => {
  isReallyOffline = !isPlaying
  enterGame()
})
addEventListener('online', () => { if (isReallyOffline) leaveGame() })

$('copy').addEventListener('click', async () => {
  let key = 'copied'
  try {
    await navigator.clipboard.writeText($('command').textContent)
  } catch {
    key = 'copyFailed'
    getSelection().selectAllChildren($('command'))
  }
  $('copy').textContent = t(key)
  setTimeout(() => { $('copy').textContent = t('copy') }, 2000)
})

const applyLanguage = () => {
  document.documentElement.lang = locale
  $('lang').value = locale
  for (const element of document.querySelectorAll('[data-text]')) element.textContent = t(element.dataset.text)
  $('tasks').replaceChildren(...BUTTONS.map(name => {
    const button = document.createElement('button')
    button.textContent = t(name)
    button.addEventListener('click', () => pickTask(name))

    return button
  }))
  if (isPlaying) drawGame()
  else {
    if (shown !== 'return') office = { ...office, say: t('say')[shown] ?? '', from: office.station }
    drawOffice()
  }
}
$('lang').addEventListener('change', event => {
  locale = event.target.value
  remember('lang', locale)
  applyLanguage()
})

playSample()
applyLanguage()
isReallyOffline = navigator.onLine === false
if (isReallyOffline || location.hash === '#game') enterGame()

// App
let installPrompt
addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  installPrompt = event
  $('install').hidden = false
})
$('install').addEventListener('click', async () => {
  $('install').hidden = true
  await installPrompt?.prompt()
})
addEventListener('appinstalled', () => { $('app').hidden = true })
// Inside another app's frame (such as Claude's own viewer) the page cannot be installed or work offline
const isFramed = (() => { try { return window.top !== window } catch { return true } })()
if (isFramed || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) $('app').hidden = true
if (!isFramed && location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js').catch(() => {})
