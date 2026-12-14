import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INITIAL_STATE, markTakingLong, reduce } from './reducer.mjs'
import { fallAsleep } from './scene.ts'

// Grok의 to_hook_json이 만드는 모양과 같게 hookEventName은 pre_tool_use, hook_event_name은 PreToolUse로 보낸다
const SNAKE = {
  SessionStart: 'session_start',
  SessionEnd: 'session_end',
  UserPromptSubmit: 'user_prompt_submit',
  PreToolUse: 'pre_tool_use',
  PostToolUse: 'post_tool_use',
  PostToolUseFailure: 'post_tool_use_failure',
  PermissionDenied: 'permission_denied',
  Notification: 'notification',
  SubagentStart: 'subagent_start',
  SubagentStop: 'subagent_stop',
  PreCompact: 'pre_compact',
  PostCompact: 'post_compact',
  Stop: 'stop',
  StopFailure: 'stop_failure',
  StopCancelled: 'stop_cancelled',
}
const grok = (name, fields = {}) => ({
  hookEventName: SNAKE[name],
  hook_event_name: name,
  sessionId: 's1',
  session_id: 's1',
  cwd: 'C:/p',
  workspaceRoot: 'C:/p',
  timestamp: '2026-11-01T00:00:00Z',
  permissionMode: 'default',
  ...fields,
})
const tool = (name, toolName, toolInput, toolUseId = 'u1') => grok(name, { toolName, tool_name: toolName, toolInput, tool_input: toolInput, toolUseId, tool_use_id: toolUseId, toolInputTruncated: false })
const play = (...events) => events.reduce(reduce, INITIAL_STATE)
const prompt = (promptId = 'p1', text = '고쳐 줘') => grok('UserPromptSubmit', { prompt: text, promptId, prompt_id: promptId })

test('오래 걸리는 표시는 진행 중인 그 요청에만 붙고 끝나면 풀린다', () => {
  const asked = reduce(INITIAL_STATE, { hook_event_name: 'UserPromptSubmit', prompt: 'x', prompt_id: 'p1' })
  assert.equal(asked.isWorking, true)
  assert.equal(markTakingLong(asked, 'old'), asked)
  assert.equal(markTakingLong(INITIAL_STATE, null), INITIAL_STATE)
  const long = markTakingLong(asked, 'p1')
  assert.equal(long.scene.isTakingLong, true)
  const tool = reduce(long, { hook_event_name: 'PreToolUse', tool_name: 'grep', tool_input: {} })
  assert.equal(tool.scene.isTakingLong, true)
  assert.equal(reduce(tool, { hook_event_name: 'Stop', prompt_id: 'p1' }).scene.isTakingLong, false)
  assert.equal(reduce(long, { hook_event_name: 'UserPromptSubmit', prompt: 'y', prompt_id: 'p2' }).scene.isTakingLong, false)
})

test('캐릭터는 정장을 입고 시작한다', () => {
  assert.equal(INITIAL_STATE.scene.outfit, 'suit')
})

test('이벤트 이름이 어떤 형식으로 와도 반응한다', () => {
  for (const name of Object.keys(SNAKE)) {
    const fields = name === 'Notification' ? { notificationType: 'permission_prompt' } : {}
    const busy = play(tool('PreToolUse', 'run_terminal_command', { command: 'x' }))
    const real = grok(name, fields)
    assert.notEqual(reduce(busy, real), busy, `실제 형식: ${name}`)
    const { hook_event_name: _, ...camelOnly } = real
    assert.notEqual(reduce(busy, camelOnly), busy, `hookEventName만: ${name}`)
  }
})

test('Grok 공식 도구 이름을 맞는 자리로 옮긴다', () => {
  const stationOf = (name, input = {}) => play(tool('PreToolUse', name, input)).scene.station
  for (const name of ['run_terminal_command', 'get_terminal_command_output', 'kill_command_or_subagent']) assert.equal(stationOf(name), 'server', name)
  for (const name of ['read_file', 'hashline_read', 'grep', 'hashline_grep', 'list_dir', 'skill', 'search_tool']) assert.equal(stationOf(name), 'archive', name)
  for (const name of ['search_replace', 'hashline_edit', 'write', 'apply_patch']) assert.equal(stationOf(name), 'workshop', name)
  for (const name of ['web_search', 'web_fetch']) assert.equal(stationOf(name), 'library', name)
  assert.equal(stationOf('spawn_subagent'), 'meeting')
  for (const name of ['ask_user_question', 'todo_write', 'enter_plan_mode', 'update_goal']) assert.equal(stationOf(name), 'desk', name)
})

test('이름이 비슷해도 잘못 분류하지 않는다', () => {
  assert.equal(play(tool('PreToolUse', 'search_replace', { file_path: 'a/b.ts' })).scene.headline, '파일을 고치고 있어요')
  assert.equal(play(tool('PreToolUse', 'get_command_or_subagent_output', {})).scene.headline, '실행 결과를 확인하고 있어요')
  assert.equal(play(tool('PreToolUse', 'kill_terminal_command', {})).scene.headline, '실행 중인 작업을 멈추고 있어요')
  assert.equal(play(tool('PreToolUse', 'review_thread', {})).scene.headline, 'review_thread 도구를 쓰고 있어요')
})

test('도구별 실제 입력 이름에서 대상을 읽는다', () => {
  const tagOf = (name, input) => play(tool('PreToolUse', name, input)).scene.tag
  assert.equal(tagOf('read_file', { target_file: 'a\\b.ts' }), 'b.ts')
  assert.equal(tagOf('search_replace', { file_path: 'a/c.ts' }), 'c.ts')
  assert.equal(tagOf('list_dir', { target_directory: 'src' }), 'src')
  assert.equal(tagOf('grep', { pattern: 'x', path: 'src' }), 'x')
  assert.equal(tagOf('run_terminal_command', { command: 'npm test' }), 'npm')
})

test('자료를 읽고 나면 들고 돌아오고 기록에 표시한다', () => {
  const input = { target_file: 'b.ts' }
  const started = play(tool('PreToolUse', 'read_file', input))
  assert.deepEqual(started.log, ['… 파일을 읽고 있어요 · b.ts'])
  const done = reduce(started, tool('PostToolUse', 'read_file', input))
  assert.equal(done.scene.station, 'desk')
  assert.equal(done.scene.isCarrying, true)
  assert.equal(done.scene.gathered, 1)
  assert.deepEqual(done.log, ['✓ 파일을 읽고 있어요 · b.ts'])
})

test('실패한 도구는 기록에 표시한다', () => {
  const input = { command: 'x' }
  const failed = play(tool('PreToolUse', 'run_terminal_command', input), tool('PostToolUseFailure', 'run_terminal_command', input))
  assert.deepEqual(failed.log, ['✗ 명령을 실행하고 있어요 · x'])
  assert.deepEqual(failed.running, [])
})

test('동시에 실행 중인 도구가 남으면 그 작업을 계속 보여 준다', () => {
  const a = { command: 'a' }
  const b = { command: 'b' }
  const both = play(tool('PreToolUse', 'run_terminal_command', a, 'ua'), tool('PreToolUse', 'run_terminal_command', b, 'ub'))
  const oneDone = reduce(both, tool('PostToolUse', 'run_terminal_command', a, 'ua'))
  assert.equal(oneDone.scene.headline, '명령을 실행하고 있어요')
  assert.equal(oneDone.scene.tag, 'b')
  assert.deepEqual(oneDone.log, ['✓ 명령을 실행하고 있어요 · a', '… 명령을 실행하고 있어요 · b'])
  const allDone = reduce(oneDone, tool('PostToolUse', 'run_terminal_command', b, 'ub'))
  assert.equal(allDone.scene.mode, 'think')
})

test('끝나면 보고하고 마지막 답변을 말풍선에 보여 준다', () => {
  const done = play(prompt(), grok('Stop', { promptId: 'p1', reason: 'end_turn', stopHookActive: false, lastAssistantMessage: '다 고쳤어요\n확인해 주세요' }))
  assert.equal(done.scene.mode, 'report')
  assert.equal(done.scene.say, '다 고쳤어요 확인해 주세요')
})

test('idle_prompt 알림은 완료 보고를 덮지 않는다', () => {
  const done = play(prompt(), grok('Stop', { promptId: 'p1' }))
  const after = reduce(done, grok('Notification', { notificationType: 'idle_prompt', message: 'waiting' }))
  assert.equal(after.scene.mode, 'report')
})

test('다른 알림은 무시하고 권한 요청만 물어보는 자세로 바꾼다', () => {
  const asked = play(grok('Notification', { notificationType: 'permission_prompt', message: 'Allow?' }))
  assert.equal(asked.scene.mode, 'ask')
  assert.equal(reduce(INITIAL_STATE, grok('Notification', { notificationType: 'task_complete' })), INITIAL_STATE)
})

test('Ctrl+C로 취소하면 멈추지 않고 자리로 돌아온다', () => {
  const stopped = play(prompt(), tool('PreToolUse', 'run_terminal_command', { command: 'x' }), grok('StopCancelled', { promptId: 'p1', reason: 'user_interrupt', cancelledBy: 'user' }))
  assert.equal(stopped.scene.station, 'desk')
  assert.equal(stopped.scene.headline, '작업을 멈췄어요')
  assert.deepEqual(stopped.running, [])
})

test('지나간 요청의 늦은 취소 보고는 새 작업을 멈추지 않는다', () => {
  const next = play(prompt('p1'), prompt('p2'), tool('PreToolUse', 'run_terminal_command', { command: 'x' }))
  assert.equal(reduce(next, grok('StopCancelled', { promptId: 'p1', reason: 'user_interrupt' })), next)
})

test('요청 번호가 없는 Stop은 보고가 아니라 대기로 맞춘다', () => {
  const settled = play(prompt(), tool('PreToolUse', 'run_terminal_command', { command: 'x' }), grok('Stop', { reason: 'session_end' }))
  assert.equal(settled.scene.mode, 'idle')
})

test('시작을 못 본 요청의 보고도 대기로 맞춘다', () => {
  const settled = play(tool('PreToolUse', 'run_terminal_command', { command: 'x' }), grok('StopCancelled', { promptId: 'unseen', reason: 'user_interrupt' }))
  assert.equal(settled.scene.mode, 'idle')
})

test('세션이 다시 시작돼도 정장을 유지한다', () => {
  const again = play(grok('SessionEnd', { reason: 'exit' }), grok('SessionStart', { source: 'startup' }))
  assert.equal(again.scene.outfit, 'suit')
  assert.equal(again.scene.station, 'desk')
  const afterError = play(prompt(), grok('StopFailure', { promptId: 'p1', error: 'server_error', errorDetails: '서버 오류' }), grok('SessionStart', { source: 'resume' }))
  assert.equal(afterError.scene.outfit, 'suit')
})

test('하위 작업자의 이벤트는 세션 상태를 흔들지 않는다', () => {
  const working = play(prompt(), tool('PreToolUse', 'spawn_subagent', { description: '조사' }), grok('SubagentStart', { subagentId: 'a1', subagentType: 'general', description: '조사' }))
  assert.equal(working.scene.station, 'meeting')
  assert.equal(reduce(working, { ...tool('PreToolUse', 'read_file', { target_file: 'x' }), subagentType: 'general' }), working)
  assert.equal(reduce(working, grok('Stop', { promptId: 'p1', subagentType: 'general' })), working)
  assert.equal(reduce(working, grok('SubagentStop', { phase: 'observe', subagentId: 'a1', subagentType: 'general' })).scene.station, 'meeting')
})

test('여러 세션을 쓰면 가장 최근 요청의 세션만 따라간다', () => {
  const first = play(prompt('p1'), tool('PreToolUse', 'read_file', { target_file: 'a' }))
  const other = { ...tool('PreToolUse', 'run_terminal_command', { command: 'x' }), sessionId: 's2', session_id: 's2' }
  assert.equal(reduce(first, other), first)
  const switched = reduce(first, { ...prompt('p9'), sessionId: 's2', session_id: 's2' })
  assert.equal(switched.sessionId, 's2')
  assert.equal(reduce(switched, other).scene.station, 'server')
})

test('모르는 이벤트와 이상한 입력도 죽지 않는다', () => {
  assert.equal(reduce(INITIAL_STATE, grok('Unknown')), INITIAL_STATE)
  assert.equal(reduce(INITIAL_STATE, {}), INITIAL_STATE)
  assert.equal(play(tool('PreToolUse', '', null)).log.length, 1)
  assert.equal(play(tool('PreToolUse', 'read_file', 'text')).log.length, 1)
  assert.equal(play(tool('PreToolUse', 'read_file', { target_file: 5 })).log.length, 1)
  assert.equal(play(grok('UserPromptSubmit', { prompt: 5 })).scene.say, '')
  assert.equal(play(tool('PostToolUse', 'read_file', {})).log.length, 0)
})

test('자는 중에 끝난 세션의 소식이 와도 깨지 않고, 새 요청에는 깬다', () => {
  const asleep = { ...INITIAL_STATE, scene: fallAsleep(INITIAL_STATE.scene) }
  assert.equal(asleep.scene.mode, 'sleep')
  assert.equal(reduce(asleep, { hook_event_name: 'Stop' }).scene.mode, 'sleep')
  const woke = reduce(asleep, { hook_event_name: 'UserPromptSubmit', prompt: 'x', prompt_id: 'p' })
  assert.equal([woke.scene.from, woke.scene.mode === 'sleep'].join(), 'bed,false')
})
