import { activityFor, advance, INITIAL, isGathering, logLine } from './scene.ts'

const AT_DESK = { station: 'desk', tag: '' }
const THINKING = { ...AT_DESK, mode: 'think', headline: '다음 할 일을 정리하고 있어요' }
const LOG_LINES = 5
const KEPT_PROMPTS = 20
// 이미 쉬는 중이면 "작업을 멈췄어요" 같은 끝맺음 문구를 대기 신호가 덮지 않는다
const SETTLED_MODES = ['report', 'error', 'home', 'idle', 'sleep']

// Grok 소스의 공식 대응표(xai-grok-tools/src/types/claude_alias.rs)를 따른다
const CLAUDE_NAMES = {
  read_file: 'Read',
  hashline_read: 'Read',
  write: 'Edit',
  search_replace: 'Edit',
  hashline_edit: 'Edit',
  apply_patch: 'Edit',
  edit: 'Edit',
  run_terminal_command: 'Bash',
  bash: 'Bash',
  grep: 'Grep',
  hashline_grep: 'Grep',
  list_dir: 'Glob',
  glob: 'Glob',
  web_search: 'WebSearch',
  web_fetch: 'WebFetch',
  spawn_subagent: 'Agent',
  task: 'Agent',
  ask_user_question: 'AskUserQuestion',
  skill: 'Skill',
  search_tool: 'ToolSearch',
}

const CHECKING_OUTPUT = { station: 'server', mode: 'run', headline: '실행 결과를 확인하고 있어요', tag: '' }
const STOPPING_TASK = { station: 'server', mode: 'run', headline: '실행 중인 작업을 멈추고 있어요', tag: '' }
const PLANNING = { ...THINKING, headline: '계획을 정리하고 있어요' }

const OWN_ACTIVITIES = {
  get_command_or_subagent_output: CHECKING_OUTPUT,
  get_terminal_command_output: CHECKING_OUTPUT,
  kill_command_or_subagent: STOPPING_TASK,
  kill_terminal_command: STOPPING_TASK,
  todo_write: PLANNING,
  update_goal: PLANNING,
  enter_plan_mode: PLANNING,
  exit_plan_mode: PLANNING,
}

const inputOf = input => ({
  ...input,
  file_path: input.file_path ?? input.target_file ?? input.path,
  pattern: input.pattern ?? input.target_directory,
})

const activityOf = event => {
  const tool = String(event.toolName ?? event.tool_name ?? '')
  const input = event.toolInput ?? event.tool_input
  if (OWN_ACTIVITIES[tool]) return OWN_ACTIVITIES[tool]

  return activityFor(CLAUDE_NAMES[tool] ?? tool, inputOf(input && typeof input === 'object' ? input : {}))
}

const textOf = (value, max = 80) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

// 문서상 hookEventName은 pre_tool_use, hook_event_name은 PreToolUse로 온다. 둘 다 같은 이름으로 맞춘다
const eventNameOf = event =>
  String(event.hook_event_name ?? event.hookEventName ?? '').replace(/_/g, '').toLowerCase()

const toolKeyOf = (event, activity) => event.toolUseId ?? event.tool_use_id ?? logLine(activity)

const finishLine = (log, activity, mark) => {
  const running = `… ${logLine(activity)}`
  const at = log.indexOf(running)
  if (at === -1) return log

  return log.map((line, i) => (i === at ? `${mark} ${logLine(activity)}` : line))
}

const finishTool = (state, event, mark) => {
  const activity = activityOf(event)
  const key = toolKeyOf(event, activity)
  const at = state.running.findIndex(tool => tool.key === key)

  return {
    activity,
    running: state.running.filter((_, i) => i !== at),
    log: finishLine(state.log, activity, mark),
  }
}

// 동시에 실행 중인 다른 도구가 남아 있으면 그 작업을 계속 보여 준다
const afterTool = (scene, running, patch, fallback, fallbackPatch = {}) => {
  const another = running.at(-1)
  if (another) return advance(scene, another.activity, patch)

  return advance(scene, fallback, { ...patch, ...fallbackPatch })
}

const settle = state => {
  const scene = SETTLED_MODES.includes(state.scene.mode) ? state.scene : advance(state.scene, INITIAL)

  return { ...state, scene, running: [], isWorking: false }
}

export const INITIAL_STATE = {
  scene: { ...INITIAL, outfit: 'suit' },
  log: [],
  running: [],
  sessionId: null,
  promptId: null,
  oldPrompts: [],
  isWorking: false,
}

const TURN_ENDS = ['stop', 'stopfailure', 'stopcancelled']

const endTurn = (state, event, activity, patch) => {
  const promptId = event.promptId ?? event.prompt_id
  // 요청 번호가 없거나 시작을 못 본 요청이면 세션 상태 보고로 보고 대기 상태로 맞춘다
  if (!promptId || promptId !== state.promptId) return settle(state)

  return { ...state, scene: advance(state.scene, activity, patch), running: [], isWorking: false }
}

const apply = (state, event) => {
  const name = eventNameOf(event)
  const isSubagentEvent = name === 'subagentstart' || name === 'subagentstop' || name === 'subagentend'
  // 하위 작업자의 도구와 종료 보고는 세션 전체의 상태가 아니다
  if ((event.subagentType ?? event.subagent_type) && !isSubagentEvent) return state

  const sessionId = event.sessionId ?? event.session_id ?? null
  const isOtherSession = sessionId && state.sessionId && sessionId !== state.sessionId
  // 여러 세션을 쓰면 가장 최근에 요청을 받은 세션만 따라간다
  if (isOtherSession && name !== 'userpromptsubmit') return state
  // 취소 보고는 다음 요청보다 늦게 올 수 있어서 지나간 요청의 보고는 버린다
  if (TURN_ENDS.includes(name) && state.oldPrompts.includes(event.promptId ?? event.prompt_id)) return state

  const current = { ...state, sessionId: sessionId ?? state.sessionId }
  const { scene, log, running } = current
  const move = (activity, patch) => ({ ...current, scene: advance(scene, activity, patch) })

  switch (name) {
    case 'sessionstart':
      return { ...INITIAL_STATE, sessionId: current.sessionId, scene: advance(scene, INITIAL, { gathered: 0 }) }
    case 'userpromptsubmit': {
      const asked = textOf(event.prompt)
      const promptId = event.promptId ?? event.prompt_id ?? null
      const oldPrompts = state.promptId ? [...state.oldPrompts, state.promptId].slice(-KEPT_PROMPTS) : state.oldPrompts
      return {
        ...current,
        scene: advance(scene, { ...THINKING, headline: '요청을 살펴보고 있어요' }, { gathered: 0, say: asked && `"${asked}"` }),
        log: [],
        running: [],
        promptId,
        oldPrompts,
        isWorking: true,
      }
    }
    case 'pretooluse': {
      const activity = activityOf(event)
      return {
        ...current,
        scene: advance(scene, activity),
        running: [...running, { key: toolKeyOf(event, activity), activity }],
        log: [...log, `… ${logLine(activity)}`].slice(-LOG_LINES),
      }
    }
    case 'posttooluse': {
      const finished = finishTool(current, event, '✓')
      const isMaterial = isGathering(finished.activity.mode) && finished.activity.tag !== ''
      const gathered = scene.gathered + (isMaterial ? 1 : 0)
      const next = isMaterial
        ? afterTool(scene, finished.running, { gathered }, { ...THINKING, headline: '자료를 들고 돌아오고 있어요' }, { isCarrying: true, say: `가져온 자료: ${finished.activity.tag}` })
        : afterTool(scene, finished.running, { gathered }, THINKING)
      return { ...current, scene: next, running: finished.running, log: finished.log }
    }
    case 'posttoolusefailure': {
      const finished = finishTool(current, event, '✗')
      return { ...current, scene: afterTool(scene, finished.running, {}, THINKING), running: finished.running, log: finished.log }
    }
    case 'permissiondenied': {
      const finished = finishTool(current, event, '✗')
      return {
        ...current,
        scene: advance(scene, { ...AT_DESK, mode: 'error', headline: '허용되지 않은 작업이에요' }),
        running: finished.running,
        log: finished.log,
      }
    }
    case 'notification': {
      const type = event.notificationType ?? event.notification_type
      // idle_prompt는 어떤 끝맺음 뒤에도 오는 대기 신호라서 보고 화면을 덮지 않는다
      if (type === 'idle_prompt') return settle(current)
      if (type === 'permission_prompt') return move({ ...AT_DESK, mode: 'ask', headline: '확인이 필요해요' }, { say: textOf(event.message) })
      return state
    }
    case 'subagentstart':
      return move({ station: 'meeting', mode: 'delegate', headline: '동료에게 일을 맡기고 있어요', tag: textOf(event.description, 40) })
    case 'subagentstop':
    case 'subagentend':
      return running.length > 0 ? current : move(THINKING)
    case 'postcompact':
      return move(THINKING)
    case 'precompact':
      return move({ ...THINKING, headline: '지금까지 한 일을 정리하고 있어요' })
    case 'stop':
      return endTurn(current, event, { station: 'front', mode: 'report', headline: '보고서를 가져왔어요', tag: '' }, { say: textOf(event.lastAssistantMessage ?? event.last_assistant_message) })
    case 'stopfailure':
      return endTurn(current, event, { ...AT_DESK, mode: 'error', headline: '문제가 생겨서 멈췄어요' }, { say: textOf(event.errorDetails ?? event.error_details) })
    case 'stopcancelled':
      return endTurn(current, event, { ...AT_DESK, mode: 'idle', headline: '작업을 멈췄어요' })
    case 'sessionend':
      return { ...current, scene: advance(scene, { station: 'door', mode: 'home', headline: '퇴근했어요', tag: '' }), running: [], sessionId: null, isWorking: false }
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
