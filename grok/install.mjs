import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { systemLocale, translate } from './i18n.ts'

const say = text => translate(systemLocale(), text)

const EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionDenied',
  'Notification',
  'SubagentStart',
  'SubagentStop',
  'PreCompact',
  'PostCompact',
  'Stop',
  'StopFailure',
  'StopCancelled',
]
const DIRECT_TIMEOUT_SECONDS = 3
const SHELL_TIMEOUT_SECONDS = 10

const target = join(homedir(), '.grok', 'hooks', 'office-buddy.json')

if (process.argv.includes('--uninstall')) {
  rmSync(target, { force: true })
  console.log(say(`훅을 지웠어요: ${target}`))
  process.exit(0)
}

const pathOf = file => fileURLToPath(new URL(file, import.meta.url)).replaceAll('\\', '/')
const launcher = pathOf('./forward.cmd')
// Grok은 공백과 특수문자가 없는 명령만 셸 없이 바로 실행한다. PowerShell을 거치면 이벤트마다 몇 초씩 걸릴 수 있다
const canRunDirectly = process.platform === 'win32' && !/[ |&;<>$~]/.test(launcher)
if (process.platform === 'win32' && !canRunDirectly) {
  console.warn(say('폴더 경로에 공백이나 특수문자가 있어서 셸을 거쳐 실행해요. 도구마다 지연이 커질 수 있으니 공백 없는 폴더로 옮기는 것을 권장해요.'))
}
// 셸을 거칠 때는 PowerShell, Git Bash, cmd 중 하나로 돌고, 슬래시 경로와 큰따옴표는 셋 다 알아듣는다
const hook = {
  hooks: [{
    type: 'command',
    command: canRunDirectly ? launcher : `node "${pathOf('./forward.mjs')}"`,
    timeout: canRunDirectly ? DIRECT_TIMEOUT_SECONDS : SHELL_TIMEOUT_SECONDS,
  }],
}
const config = { hooks: Object.fromEntries(EVENTS.map(event => [event, [hook]])) }

// 메일 서비스가 .cmd가 든 압축 파일을 막아서 패키지에 넣지 않고 설치할 때 만든다
if (canRunDirectly) writeFileSync(fileURLToPath(new URL('./forward.cmd', import.meta.url)), '@node --no-warnings "%~dp0forward.mjs"\r\n')
mkdirSync(join(homedir(), '.grok', 'hooks'), { recursive: true })
writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`)
console.log(say(`훅을 설치했어요: ${target}`))
