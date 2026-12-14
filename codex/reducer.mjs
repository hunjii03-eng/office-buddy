import { activityFor, advance, INITIAL, isGathering, logLine } from './scene.ts'
import { activityOf } from './tools.mjs'

const AT_DESK = { station: 'desk', tag: '' }
const THINKING = { ...AT_DESK, mode: 'think', headline: '다음 할 일을 정리하고 있어요' }
const RETURNING = { ...THINKING, headline: '자료를 들고 돌아오고 있어요' }
const LOG_LINES = 5
const KEPT_TURNS = 20
const KEPT_ON_EXIT = ['report', 'error', 'home']
const OUT_OF_USAGE = [
  'usage_limit_exceeded',
  'session_budget_exceeded',
  'api_key_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'organization_spend_limit_exceeded',
]

const textOf = (value, max = 80) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

const toolKeyOf = (event, activity) => event.tool_use_id ?? logLine(activity)

// 작은 모델은 편한 옷, 나머지는 정장을 입는다
export const outfitFor = model => (/mini|nano|spark|lite/i.test(String(model ?? '')) ? 'casual' : 'suit')

const finishLine = (log, activity) => {
  const at = log.indexOf(`… ${logLine(activity)}`)

  return at === -1 ? log : log.map((line, i) => (i === at ? `✓ ${logLine(activity)}` : line))
}

const failLine = (log, activity) => {
  const at = log.indexOf(`… ${logLine(activity)}`)

  return at === -1 ? log : log.map((line, i) => (i === at ? `✗ ${logLine(activity)}` : line))
}

// 동시에 실행 중인 다른 도구가 남아 있으면 그 작업을 계속 보여 준다
const afterTool = (scene, running, patch, fallback, fallbackPatch = {}) => {
  const another = running.at(-1)
  if (another) return advance(scene, another.activity, patch)

  return advance(scene, fallback, { ...patch, ...fallbackPatch })
}

const materialPatch = tag => ({ isCarrying: true, say: `가져온 자료: ${tag}` })

const failRunning = state => state.running.reduce((log, tool) => failLine(log, tool.activity), state.log)

const endTurn = (state, activity, patch) => ({
  ...state,
  scene: advance(state.scene, activity, patch),
  running: [],
  narration: '',
  isWorking: false,
})

export const INITIAL_STATE = {
  scene: { ...INITIAL, outfit: 'suit' },
  log: [],
  running: [],
  narration: '',
  sessionId: null,
  promptId: null,
  oldTurns: [],
  isWorking: false,
}

const apply = (state, event) => {
  const name = String(event.hook_event_name ?? '').toLowerCase()
  const isSubagentEvent = name === 'subagentstart' || name === 'subagentstop'
  // 하위 작업자의 도구는 A를 끌고 다니지 않는다
  if (event.agent_id && !isSubagentEvent) return state

  const sessionId = event.session_id ?? null
  const isOtherSession = sessionId && state.sessionId && sessionId !== state.sessionId
  // 여러 세션을 쓰면 가장 최근에 요청을 받은 세션만 따라간다
  if (isOtherSession && name !== 'userpromptsubmit') return state
  // 지나간 요청의 늦은 보고는 버린다
  if (event.turn_id && name !== 'userpromptsubmit' && state.oldTurns.includes(event.turn_id)) return state
  // 기록 파일에서 온 소식은 지금 요청의 것만 쓴다
  if (name.startsWith('office') && (!state.isWorking || (event.turn_id ?? state.promptId) !== state.promptId)) return state

  const outfit = event.model ? outfitFor(event.model) : state.scene.outfit
  const scene = outfit === state.scene.outfit ? state.scene : { ...state.scene, outfit }
  const current = { ...state, scene, sessionId: sessionId ?? state.sessionId }
  const { log, running } = current
  const move = (activity, patch) => ({ ...current, scene: advance(scene, activity, patch) })

  switch (name) {
    case 'sessionstart':
      // 압축 뒤에도 SessionStart가 올 수 있어서 일하는 중이면 그대로 둔다
      if (state.isWorking) return current
      return { ...INITIAL_STATE, sessionId: current.sessionId, scene: advance(scene, INITIAL, { gathered: 0 }) }
    case 'userpromptsubmit': {
      const asked = textOf(event.prompt)
      const turn = event.turn_id ?? null
      const say = asked && `"${asked}"`
      // 일하는 도중에 덧붙인 말은 같은 요청이므로 하던 일을 지우지 않는다
      if (turn && turn === state.promptId && state.isWorking) return { ...current, scene: { ...scene, say } }
      const oldTurns = state.promptId ? [...state.oldTurns, state.promptId].slice(-KEPT_TURNS) : state.oldTurns
      return {
        ...current,
        scene: advance(scene, { ...THINKING, headline: '요청을 살펴보고 있어요' }, { gathered: 0, say }),
        log: [],
        running: [],
        narration: '',
        promptId: turn,
        oldTurns,
        isWorking: true,
      }
    }
    case 'pretooluse': {
      const activity = activityOf(event)
      return {
        ...current,
        scene: advance(scene, activity, { say: current.narration }),
        narration: '',
        running: [...running, { key: toolKeyOf(event, activity), activity }],
        log: [...log, `… ${logLine(activity)}`].slice(-LOG_LINES),
      }
    }
    case 'posttooluse': {
      const activity = activityOf(event)
      const key = toolKeyOf(event, activity)
      const at = running.findIndex(tool => tool.key === key)
      const left = running.filter((_, i) => i !== at)
      const isMaterial = isGathering(activity.mode) && activity.tag !== ''
      const gathered = scene.gathered + (isMaterial ? 1 : 0)
      return {
        ...current,
        scene: isMaterial
          ? afterTool(scene, left, { gathered }, RETURNING, materialPatch(activity.tag))
          : afterTool(scene, left, { gathered }, THINKING),
        running: left,
        log: finishLine(log, activity),
      }
    }
    // 거절되거나 막힌 도구는 PostToolUse가 오지 않아서 기록 파일에서 끝난 것을 안다.
    // PostToolUse가 온 도구는 이미 빠져 있다
    case 'officetoolended': {
      const ended = running.find(tool => tool.key === event.tool_use_id)
      if (!ended) return state
      const left = running.filter(tool => tool !== ended)
      return { ...current, scene: afterTool(scene, left, {}, THINKING), running: left, log: failLine(log, ended.activity) }
    }
    case 'permissionrequest':
      return move({ ...AT_DESK, mode: 'ask', headline: '확인이 필요해요' }, { say: activityOf(event).tag })
    // 승인했다는 소식은 훅에도 기록 파일에도 오지 않아서, 이미 실행 중일 수 있다고 알려 준다
    case 'officemaybeapproved':
      return scene.mode === 'ask' ? { ...current, scene: { ...scene, say: '승인했다면 지금 실행하고 있어요' } } : state
    case 'subagentstart':
      return move({ station: 'meeting', mode: 'delegate', headline: '동료에게 일을 맡기고 있어요', tag: textOf(event.agent_type, 40) })
    case 'subagentstop':
      return running.length > 0 || !state.isWorking ? current : move(THINKING)
    case 'precompact':
      return move({ ...THINKING, headline: '지금까지 한 일을 정리하고 있어요' })
    case 'postcompact':
      return state.isWorking ? move(THINKING) : move(INITIAL)
    case 'officenarration': {
      const text = textOf(event.text, 120)
      if (text === '') return state
      return { ...current, scene: { ...scene, say: text }, narration: text }
    }
    case 'officewebsearch': {
      const activity = event.url ? activityFor('WebFetch', { url: event.url }) : activityFor('WebSearch', { query: textOf(event.query) })
      const gathered = scene.gathered + (activity.tag ? 1 : 0)
      return {
        ...current,
        scene: running.length > 0 ? { ...scene, gathered } : advance(scene, activity, { gathered, say: current.narration }),
        narration: '',
        log: [...log, `✓ ${logLine(activity)}`].slice(-LOG_LINES),
      }
    }
    case 'officewebreturn':
      return running.length === 0 && scene.station === 'library' ? move(RETURNING, scene.tag ? materialPatch(scene.tag) : {}) : state
    case 'stop':
      return endTurn(current, { station: 'front', mode: 'report', headline: '보고서를 가져왔어요', tag: '' }, { say: textOf(event.last_assistant_message) })
    case 'interrupt':
    case 'officeaborted':
      return endTurn({ ...current, log: failRunning(current) }, { ...AT_DESK, mode: 'idle', headline: '작업을 멈췄어요' })
    case 'officetaskerror':
      return OUT_OF_USAGE.includes(event.kind)
        ? endTurn({ ...current, log: failRunning(current) }, { station: 'door', mode: 'home', headline: '토큰이 떨어져서 퇴근했어요', tag: '' })
        : endTurn({ ...current, log: failRunning(current) }, { ...AT_DESK, mode: 'error', headline: '문제가 생겨서 멈췄어요' })
    case 'sessionend': {
      const ended = { ...current, running: [], narration: '', sessionId: null, isWorking: false }
      // codex exec는 답변 직후에 세션을 닫으므로 보고서와 오류 화면은 남겨 둔다
      if (!state.isWorking && KEPT_ON_EXIT.includes(scene.mode)) return ended
      return { ...ended, scene: advance(scene, { station: 'door', mode: 'home', headline: '퇴근했어요', tag: '' }) }
    }
    default:
      return state
  }
}

export const reduce = (state, event) => {
  const next = apply(state, event)
  if (next.isWorking || !next.scene.isTakingLong) {
    // 새 요청은 처음부터 다시 잰다
    return next.promptId !== state.promptId && next.scene.isTakingLong ? { ...next, scene: { ...next.scene, isTakingLong: false } } : next
  }

  return { ...next, scene: { ...next.scene, isTakingLong: false } }
}

// 서버의 타이머가 부른다. 그사이 요청이 끝났거나 바뀌었으면 아무것도 하지 않는다
export const markTakingLong = (state, promptId) =>
  state.isWorking && state.promptId === promptId ? { ...state, scene: { ...state.scene, isTakingLong: true } } : state
