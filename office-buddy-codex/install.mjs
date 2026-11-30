import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { systemLocale, translate } from './i18n.ts'

const say = text => translate(systemLocale(), text)

// Codex 소스(codex-rs/protocol/src/hooks.rs)의 이벤트 이름
const EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PermissionRequest',
  'SubagentStart',
  'SubagentStop',
  'PreCompact',
  'PostCompact',
  'Stop',
  'Interrupt',
]
const SHORT_EVENTS = ['SessionEnd', 'Interrupt']
const TIMEOUT_SECONDS = 10
const SHORT_TIMEOUT_SECONDS = 3
const MARK = 'office-buddy-codex-hook'
const BOM = 0xfeff

const fail = message => {
  console.error(message)
  process.exit(1)
}

const folder = process.env.CODEX_HOME || join(homedir(), '.codex')
const target = join(folder, 'hooks.json')
const isUninstall = process.argv.includes('--uninstall')
const forward = fileURLToPath(new URL('./forward.mjs', import.meta.url)).replaceAll('\\', '/')
if (/["$`%!]/.test(forward)) fail(`Unsupported character in the folder path: ${forward}`)
// 뒤의 표시는 지울 때 우리 훅을 알아보는 데만 쓴다
const command = `node --no-warnings "${forward}" ${MARK}`

const isOurs = hook => typeof hook?.command === 'string' && hook.command.includes(MARK)
const withoutOurs = groups =>
  groups.flatMap(group => {
    if (!Array.isArray(group?.hooks) || !group.hooks.some(isOurs)) return [group]
    const hooks = group.hooks.filter(hook => !isOurs(hook))
    return hooks.length > 0 ? [{ ...group, hooks }] : []
  })

const readExisting = () => {
  if (!existsSync(target)) return { hooks: {} }
  try {
    const text = readFileSync(target, 'utf8')
    const file = JSON.parse(text.charCodeAt(0) === BOM ? text.slice(1) : text)
    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
    if (!isObject(file)) throw new Error('not an object')
    if (file.hooks !== undefined && !isObject(file.hooks)) throw new Error('hooks is not an object')
    if (!Object.values(file.hooks ?? {}).every(Array.isArray)) throw new Error('an event is not a list')
    return file
  } catch (error) {
    return fail(`Left unchanged because it could not be read: ${target} (${error.message})`)
  }
}

if (isUninstall && !existsSync(target)) {
  console.log(say(`훅을 지웠어요: ${target}`))
  process.exit(0)
}

// Codex의 훅 파일은 하나뿐이라 다른 훅을 지우지 않고 우리 것만 넣고 뺀다
const file = readExisting()
const hooks = {}
for (const [event, groups] of Object.entries(file.hooks ?? {})) {
  const kept = withoutOurs(groups)
  if (kept.length > 0) hooks[event] = kept
}
if (!isUninstall) {
  for (const event of EVENTS) {
    const timeout = SHORT_EVENTS.includes(event) ? SHORT_TIMEOUT_SECONDS : TIMEOUT_SECONDS
    hooks[event] = [...(hooks[event] ?? []), { hooks: [{ type: 'command', command, timeout }] }]
  }
}

mkdirSync(folder, { recursive: true })
// 처음 설치하기 전의 원본을 한 번만 남긴다
const backup = `${target}.before-office-buddy`
if (existsSync(target) && !existsSync(backup)) copyFileSync(target, backup)
// 쓰다가 멈춰도 원래 파일이 깨지지 않게 새 파일을 다 쓴 다음 바꾼다
const draft = `${target}.office-buddy-tmp`
writeFileSync(draft, `${JSON.stringify({ ...file, hooks }, null, 2)}\n`)
renameSync(draft, target)

console.log(say(isUninstall ? `훅을 지웠어요: ${target}` : `훅을 설치했어요: ${target}`))
if (!isUninstall) console.log(say('Codex에서 /hooks를 열어 이 훅을 신뢰해 주세요. 신뢰하기 전에는 실행되지 않아요.'))
