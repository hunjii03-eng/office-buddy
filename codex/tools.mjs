import { activityFor } from './scene.ts'

const THINKING = { station: 'desk', mode: 'think', headline: '다음 할 일을 정리하고 있어요', tag: '' }
const PLANNING = { ...THINKING, headline: '계획을 정리하고 있어요' }
const CHECKING_OUTPUT = { station: 'server', mode: 'run', headline: '실행 결과를 확인하고 있어요', tag: '' }

const WAITING = { station: 'meeting', mode: 'think', headline: '동료의 답을 기다리고 있어요', tag: '' }

const OWN_ACTIVITIES = {
  wait_agent: WAITING,
  list_agents: THINKING,
  interrupt_agent: THINKING,
  write_stdin: CHECKING_OUTPUT,
  update_plan: PLANNING,
  get_goal: PLANNING,
  create_goal: PLANNING,
  update_goal: PLANNING,
}

const CLAUDE_NAMES = {
  spawn_agent: 'Agent',
  followup_task: 'Agent',
  send_message: 'Agent',
  request_user_input: 'AskUserQuestion',
  tool_search: 'ToolSearch',
  view_image: 'Read',
}

const READERS = new Set(['cat', 'type', 'get-content', 'gc', 'head', 'tail', 'less', 'more', 'bat', 'nl', 'sed', 'wc'])
const SEARCHERS = new Set(['rg', 'grep', 'egrep', 'fgrep', 'findstr', 'select-string', 'sls', 'fd', 'ag'])
const LISTERS = new Set(['ls', 'dir', 'tree', 'find', 'get-childitem', 'gci'])
const FETCHERS = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'invoke-restmethod', 'irm'])
const SETTERS = new Set(['cd', 'set-location', 'sl', 'pushd', 'export', 'set', 'true'])

const unquote = word => word.replace(/^(['"])(.*)\1$/, '$2')
const wordsOf = text => (text.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? []).map(unquote)

// cd로 폴더를 옮기거나 환경 변수를 정하는 앞부분은 건너뛰고 실제로 하는 일을 찾는다
const mainWordsOf = command => {
  const parts = command.split(/\s*(?:&&|\|\||;|\r?\n)\s*/).filter(Boolean)
  for (const part of parts) {
    const words = wordsOf(part.split(/\s\|\s/)[0])
    while (words.length > 0 && /^\w+=/.test(words[0])) words.shift()
    const name = (words[0] ?? '').toLowerCase()
    if (name !== '' && !name.startsWith('$env:') && !SETTERS.has(name)) return words
  }

  return []
}

const commandActivity = command => {
  const words = mainWordsOf(command)
  const name = (words[0] ?? '').toLowerCase().replace(/^.*[\\/]/, '').replace(/\.exe$/, '')
  const args = words.slice(1).filter(word => !word.startsWith('-'))
  // sed -i나 리다이렉션은 읽기가 아니라 고치기라서 실행으로 본다
  const changesFile = /(^|[^0-9&=-])>{1,2}\s*[^&\s]/.test(command) || (name === 'sed' && words.some(word => /^-[a-z]*i/.test(word)))

  if (!changesFile && READERS.has(name)) {
    return activityFor('Read', { file_path: args.filter(word => !/^\d+(,\d+)?p?$/.test(word)).at(-1) ?? '' })
  }
  if (!changesFile && SEARCHERS.has(name)) return activityFor('Grep', { pattern: args[0] ?? '' })
  if (!changesFile && LISTERS.has(name)) return activityFor('Glob', { pattern: args[0] ?? '' })
  if (FETCHERS.has(name)) return activityFor('WebFetch', { url: words.find(word => /^https?:\/\//i.test(word)) ?? '' })

  // 명령에 비밀 값이 섞일 수 있어서 프로그램 이름과 평범한 하위 명령까지만 보여 준다
  const sub = words[1] && /^[a-z][a-z-]{1,15}$/.test(words[1]) ? ` ${words[1]}` : ''

  return activityFor('Bash', { description: `${name}${sub}` })
}

const patchActivity = patch => {
  const files = [...patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map(match => match[1].trim())

  return activityFor('Edit', { file_path: files[0] ?? '' })
}

export const activityOf = event => {
  // 하위 에이전트 도구는 collaborationspawn_agent처럼 묶음 이름이 붙어서 온다
  const tool = String(event.tool_name ?? '').replace(/^collaboration[._]*(?=[a-z])/, '')
  const input = event.tool_input && typeof event.tool_input === 'object' ? event.tool_input : {}
  const command = typeof input.command === 'string' ? input.command : ''
  if (Object.hasOwn(OWN_ACTIVITIES, tool)) return OWN_ACTIVITIES[tool]
  if (tool === 'Bash') return commandActivity(command)
  if (tool === 'apply_patch') return patchActivity(command)

  const name = Object.hasOwn(CLAUDE_NAMES, tool) ? CLAUDE_NAMES[tool] : tool
  const description = input.task_name ?? input.agent_type ?? String(input.target ?? '').split('/').pop()

  return activityFor(name, { ...input, description, file_path: input.file_path ?? input.path })
}
