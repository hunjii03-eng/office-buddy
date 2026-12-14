import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Activity, ChoiceId, Plan, Report, Situation } from '../types'
import type { Usage } from './access'
import { dayOf, decideAccess, recordAccess } from './access'
import { letterOf, NO_SITUATION, OFFLINE, ON_THE_PHONE, outfitFor, situationForError, situationForRefusal, WENT_HOME } from './problems'
import { activityFor, advance, fallAsleep, INITIAL, isGathering, isResting, LONG_WAIT_LINE, logLine, presenceLabel, presenceOf, renderScene, showsLongWait } from './scene'
import { launch, newGame, steer, stepGame, TICKS_PER_SECOND } from './game'
import { renderGame, SCENE_HEIGHT, SCENE_WIDTH } from './game-scene'
import { localeFromSetting, systemLocale, translate, translateLogLine } from './i18n'
import type { Locale } from './i18n'

const PANE = 'office-buddy'
const GAME_TICK_MS = 66
const GAME_STEPS_PER_TICK = Math.round((GAME_TICK_MS / 1000) * TICKS_PER_SECOND)
const GAME_MAX_WIDTH = 460
const PROBE_URL = 'https://api.anthropic.com'
const PROBE_EVERY_MS = 20000
// 망에 닿지 못한 실패는 `$.http.fetch(주소) failed: ENOTFOUND`, 조직 정책 같은 거절은 `$.http.fetch: 이유` 모양이다
const NETWORK_FAILURE = /\) failed: /
const CHOICE_COLUMNS = 30
const CELL_PIXELS = 8
const LONG_WAIT_MS = 60000
// 할 일 없이 이만큼 쉬면 침대에 가서 잔다
const SLEEP_AFTER_MS = 60000
const REST_CHECK_MS = 10000

const NO_REPORT: Report = { status: 'none', answer: '', adLeft: 0 }

const scene = atom({ plugin: 'office-buddy', key: 'scene' } as const, INITIAL)
const report = atom({ plugin: 'office-buddy', key: 'report' } as const, NO_REPORT)
const plan = atom<'office-buddy', 'plan'>({ plugin: 'office-buddy', key: 'plan' } as const, 'free')
const log = atom({ plugin: 'office-buddy', key: 'log' } as const, [])
const situation = atom({ plugin: 'office-buddy', key: 'situation' } as const, NO_SITUATION)
const bestScore = atom({ plugin: 'office-buddy', key: 'bestScore' } as const, 0)
const game = atom({ plugin: 'office-buddy', key: 'game' } as const, newGame(1))

const AT_DESK = { station: 'desk', tag: '' } as const
const THINKING: Activity = { ...AT_DESK, mode: 'think', headline: '다음 할 일을 정리하고 있어요' }
const WRITING: Activity = { ...AT_DESK, mode: 'write', headline: '답변을 쓰고 있어요' }
const SUBMITTING: Activity = { station: 'front', mode: 'report', headline: '보고서를 가져왔어요', tag: '' }

const NARRATE = `While office-buddy is on, the user watches a character whose speech bubble shows your plain-language narration. Before each tool call, write one short sentence in the user's language saying what you are about to do and why.`

let adTimer: Timer | undefined
let longWaitTimer: Timer | undefined
// 이 모드의 언어 설정, Claude Code의 언어 설정, 시스템 언어 순서로 따른다
let locale: Locale = systemLocale()
const tr = (text: string) => translate(locale, text)
let isLocaleSettled = false

const settleLocale = async ($: EngineInterface) => {
  if (isLocaleSettled) return
  isLocaleSettled = true
  // 설정을 읽지 못해도 패널은 시스템 언어로 계속 그린다
  try {
    const fromClaude = localeFromSetting((await $.settings.read()).language)
    if (fromClaude) locale = fromClaude
  } catch {}
}
let lastPrompt = ''

const readUsage = async ($: EngineInterface): Promise<Usage> =>
  ((await $.store.get('usage')) as Usage | undefined) ?? { day: dayOf(Date.now()), freeReports: 0, adsWatched: 0 }

const openReport = async ($: EngineInterface) => {
  await update($, report, (current): Report => ({ ...current, status: 'open', adLeft: 0 }))
  await update($, scene, current => advance(current, INITIAL))
}

const pressReport = async ($: EngineInterface) => {
  const usage = await readUsage($)
  const now = Date.now()
  const decision = decideAccess({
    subscription: { plan: await read($, plan), status: 'active' },
    isUnlocked: false,
    isAdAvailable: true,
    usage,
    now,
  })

  if (decision.kind === 'upgrade') {
    await update($, report, (current): Report => ({ ...current, status: 'limit' }))

    return
  }

  if (decision.kind === 'open') {
    await $.store.set('usage', recordAccess(usage, decision, now))
    await openReport($)

    return
  }

  await update($, report, (current): Report => ({ ...current, status: 'ad', adLeft: decision.seconds }))
  adTimer?.cancel()
  adTimer = $.clock.every(1000, () => {
    void (async () => {
      const left = (await read($, report)).adLeft - 1
      if (left > 0) {
        await update($, report, (current): Report => ({ ...current, adLeft: left }))

        return
      }
      adTimer?.cancel()
      // 광고를 끝까지 본 경우에만 횟수를 세고 보고서를 연다
      await $.store.set('usage', recordAccess(await readUsage($), decision, Date.now()))
      await openReport($)
    })()
  })
}

const cancelAd = async ($: EngineInterface) => {
  adTimer?.cancel()
  await update($, report, (current): Report => ({ ...current, status: 'ready', adLeft: 0 }))
}

const closeReport = async ($: EngineInterface) => {
  await update($, report, () => NO_REPORT)
}

const showSituation = async ($: EngineInterface, next: Situation) => {
  await update($, situation, () => next)
  await update($, report, () => NO_REPORT)
  const say = { headline: next.title, tag: '' }
  if (next.kind === 'home') await update($, scene, current => advance(current, { ...say, station: 'door', mode: 'home' }, { say: next.detail }))
  if (next.kind === 'phone') await update($, scene, current => advance(current, { ...say, station: 'door', mode: 'phone' }, { say: next.detail, from: 'door' }))
  if (next.kind === 'problem') await update($, scene, current => advance(current, { ...say, station: 'desk', mode: 'error' }, { say: next.detail }))
}

const resume = async ($: EngineInterface, text: string) => {
  beforeOffline = NO_SITUATION
  await update($, situation, () => NO_SITUATION)
  await update($, scene, current => advance(current, INITIAL))
  if (text !== '') await $.prompt.submit({ text })
}

const choose = async ($: EngineInterface, id: ChoiceId) => {
  if (id === 'call') await showSituation($, ON_THE_PHONE)
  if (id === 'hangup') await showSituation($, WENT_HOME)
  if (id === 'dismiss') await resume($, '')
  if (id === 'retry') await resume($, lastPrompt)
  if (id === 'continue') await resume($, tr('끊긴 곳부터 이어서 써 줘'))
  if (id === 'different') await resume($, tr(`방금 요청을 다른 방법으로 다시 해 줘: ${lastPrompt}`))
}

const isConnected = async ($: EngineInterface) => {
  try {
    await $.http.fetch(PROBE_URL, { method: 'HEAD' })

    return true
  } catch (error) {
    return !NETWORK_FAILURE.test(String(error))
  }
}

// 시연 중에는 인터넷이 멀쩡해도 게임을 닫지 않는다
let isOfflineDemo = false
// 끊겼을 때 떠 있던 안내: 연결이 돌아오면 다시 보여 준다
let beforeOffline: Situation = NO_SITUATION
let didLastProbeFail = false
// 확인 주소만 막힌 네트워크(방화벽, 게이트웨이)에서는 게임을 띄우지 않는다
let isProbeBlocked = false
let isStepping = false

const startOfflineGame = async ($: EngineInterface) => {
  const best = await read($, bestScore)
  await update($, game, () => newGame(Date.now(), best))
  await update($, situation, () => OFFLINE)
}

const stepOfflineGame = async ($: EngineInterface) => {
  // 호스트의 응답이 느려도 틱이 겹치지 않게 한다
  if (isStepping) return
  isStepping = true
  try {
    const { kind } = await read($, situation)
    if (kind !== 'offline') return
    const shown = await read($, game)
    // 대기 화면과 끝난 화면은 움직일 것이 없어서 다시 그리지 않는다
    if (shown.status === 'waiting' || (shown.status !== 'flying' && shown.restTicks > 60)) return
    let finishedBest = 0
    // 읽어 둔 값이 아니라 최신 값에서 진행해야 그사이 누른 키가 사라지지 않는다
    await update($, game, latest => {
      let next = latest
      for (let i = 0; i < GAME_STEPS_PER_TICK; i += 1) next = stepGame(next)
      finishedBest = latest.status === 'flying' && next.status !== 'flying' ? next.best : 0
      return next
    })
    if (finishedBest > (await read($, bestScore))) {
      const best = finishedBest
      await update($, bestScore, () => best)
      await $.store.set('bestScore', best)
    }
  } finally {
    isStepping = false
  }
}

const controlOfflineGame = async ($: EngineInterface, control: string) => {
  if (control === 'launch') await update($, game, current => launch(current))
  if (control === 'left') await update($, game, current => steer(current, -1))
  if (control === 'right') await update($, game, current => steer(current, 1))
}

// 책상에서 쉰 시간. 확인할 때마다 더하고, 쉬는 중이 아니면 0으로 돌린다
let restedMs = 0

// 문제 안내나 게임이 떠 있을 때는 자러 가지 않는다
const checkRest = async ($: EngineInterface) => {
  const current = await read($, scene)
  if (!isResting(current) || (await read($, situation)).kind !== 'none') {
    restedMs = 0

    return
  }
  restedMs += REST_CHECK_MS
  if (restedMs >= SLEEP_AFTER_MS) await update($, scene, latest => fallAsleep(latest))
}

// 자는 동안 누르면 우주선 게임을 한다. 인터넷이 멀쩡해도 닫히지 않고, 그만하면 다시 자는 모습으로 돌아온다
const playWhileAsleep = async ($: EngineInterface) => {
  isOfflineDemo = true
  beforeOffline = NO_SITUATION
  await startOfflineGame($)
}

const stopPlaying = async ($: EngineInterface) => {
  isOfflineDemo = false
  beforeOffline = NO_SITUATION
  await update($, situation, () => NO_SITUATION)
}

const leaveOffline = async ($: EngineInterface) => {
  const back = beforeOffline
  beforeOffline = NO_SITUATION
  if (back.kind === 'none') await update($, situation, () => NO_SITUATION)
  else await showSituation($, back)
}

const checkConnection = async ($: EngineInterface) => {
  const isOnline = await isConnected($)
  didLastProbeFail = !isOnline
  if (isOnline) isProbeBlocked = false
  else if (isProbeBlocked) return true
  const current = await read($, situation)
  if (!isOnline && current.kind !== 'offline') {
    beforeOffline = current
    await startOfflineGame($)
  }
  if (isOnline && current.kind === 'offline' && !isOfflineDemo) await leaveOffline($)

  return isOnline
}

export const register: Register = (on, options) => {
  const chosenLocale = localeFromSetting(options.language)
  locale = chosenLocale ?? systemLocale()
  isLocaleSettled = chosenLocale !== undefined
  const running = new Map<string, Activity>()
  const visible = new Set<string>()
  const hidden = new Set<string>()
  let canHide = false
  let narration = ''
  let lastMaterial = ''

  on('session.start', async ($, e, next) => {
    await settleLocale($)
    await $.command.register({ name: 'office', description: tr('사무실 캐릭터 패널을 엽니다') })
    await $.command.register({ name: 'office-plan', description: tr('광고 판단을 시험할 요금제를 바꿉니다'), argumentHint: 'free | paid' })
    await $.command.register({ name: 'office-demo', description: tr('문제 상황 화면을 미리 봅니다'), argumentHint: 'offline | home | error | clear' })
    const saved = await $.store.get('plan')
    if (saved === 'free' || saved === 'paid') await update($, plan, () => saved)
    const best = await $.store.get('bestScore')
    if (typeof best === 'number') await update($, bestScore, () => best)
    const model = await $.session.model()
    await update($, scene, current => ({ ...current, outfit: outfitFor(model) }))
    void $.ui.open({ id: PANE, title: tr('사무실') }).then(opened => {
      canHide = opened.isPlaced && options.hideAnswers !== false
    })
    $.clock.every(PROBE_EVERY_MS, () => void checkConnection($))
    $.clock.every(GAME_TICK_MS, () => void stepOfflineGame($))
    $.clock.every(REST_CHECK_MS, () => void checkRest($))

    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const { sections } = await next(e)

    return { sections: [...sections, { id: 'office-buddy:narrate', text: NARRATE, scope: 'session' }] }
  })

  on('command.run', { command: 'office' }, async $ => {
    await settleLocale($)
    const opened = await $.ui.open({ id: PANE, title: tr('사무실') })
    canHide = opened.isPlaced && options.hideAnswers !== false

    return { text: tr('사무실 패널을 열었습니다.') }
  })

  on('command.run', { command: 'office-plan' }, async ($, e) => {
    await settleLocale($)
    const asked = e.args.trim()
    if (asked !== 'free' && asked !== 'paid') return { text: tr('`/office-plan free` 또는 `/office-plan paid`로 입력해 주세요.') }
    const chosen: Plan = asked
    await update($, plan, () => chosen)
    await $.store.set('plan', chosen)

    return { text: tr(chosen === 'paid' ? '유료 고객으로 시험합니다. 광고 없이 열려요.' : '무료 고객으로 시험합니다. 광고를 본 뒤 열려요.') }
  })

  on('command.run', { command: 'office-demo' }, async ($, e) => {
    await settleLocale($)
    const asked = e.args.trim()
    if (!['offline', 'home', 'error', 'clear'].includes(asked)) return { text: tr('`/office-demo offline`, `home`, `error`, `clear` 중 하나로 입력해 주세요.') }
    isOfflineDemo = asked === 'offline'
    beforeOffline = NO_SITUATION
    if (asked === 'offline') await startOfflineGame($)
    else if (asked === 'home') await showSituation($, WENT_HOME)
    else if (asked === 'error') await showSituation($, situationForError('server_error'))
    else await resume($, '')

    return { text: tr(`${asked} 화면으로 바꿨습니다.`) }
  })

  on('turn.start', async ($, e, next) => {
    // 서브에이전트가 시작해도 사용자의 요청은 계속 진행 중이다
    if (e.agentId !== undefined) return next(e)

    running.clear()
    narration = ''
    lastMaterial = ''
    // 새 요청이 시작되면 시연은 끝난 것이고, 이후의 끊김은 실제 끊김이다
    isOfflineDemo = false
    beforeOffline = NO_SITUATION
    if (e.text !== '') lastPrompt = e.text
    adTimer?.cancel()
    // 열지 않은 이전 보고서의 답변은 다음 턴이 시작되면 그대로 보여준다
    for (const id of hidden) visible.add(id)
    hidden.clear()
    const asked = e.text.replace(/\s+/g, ' ').trim()
    await update($, situation, () => NO_SITUATION)
    await update($, report, () => ({ ...NO_REPORT, status: 'working' }))
    await update($, scene, current =>
      advance(current, { ...THINKING, headline: '요청을 살펴보고 있어요' }, { gathered: 0, isTakingLong: false, say: asked === '' ? '' : `"${asked.slice(0, 40)}"` }),
    )
    longWaitTimer?.cancel()
    // 말풍선만 바꾸는 것이니 걷는 장면을 다시 틀지 않는다
    longWaitTimer = $.clock.after(LONG_WAIT_MS, () => void update($, scene, current => ({ ...current, isTakingLong: true, from: current.station })))
    await update($, log, () => [])

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)

    await update($, scene, current => ({ ...current, outfit: outfitFor(e.model) }))
    let written = ''
    for await (const chunk of next(e)) {
      if (chunk.kind === 'text') {
        written += chunk.text
        if (running.size === 0) await update($, scene, current => advance(current, WRITING))
      }
      // 도구를 쓰기 전에 사용자에게 한 말은 그 작업의 설명으로 말풍선에 쓴다
      if (chunk.kind === 'tool') narration = written.replace(/\s+/g, ' ').trim()
      yield chunk
    }
  })

  on('tool.call', async ($, e, next) => {
    // 서브에이전트의 도구는 A를 끌고 다니지 않는다
    if (e.agentId !== undefined) return next(e)

    const activity = activityFor(e.tool, e as unknown as Record<string, unknown>)
    running.set(e.tool_use_id, activity)
    const say = narration
    narration = ''
    await update($, scene, current => advance(current, activity, { say }))
    await update($, log, lines => [...lines, `… ${logLine(activity)}`].slice(-5))

    const ran = await next(e)

    running.delete(e.tool_use_id)
    const mark = ran.isError ? '✗' : '✓'
    await update($, log, lines =>
      lines.map(line => (line === `… ${logLine(activity)}` ? `${mark} ${logLine(activity)}` : line)),
    )

    const another = [...running.values()].pop()
    const isMaterial = !ran.isError && isGathering(activity.mode) && activity.tag !== ''
    if (isMaterial) lastMaterial = activity.tag
    await update($, scene, current => {
      const gathered = current.gathered + (isMaterial ? 1 : 0)
      if (another !== undefined) return advance(current, another, { gathered })
      if (isMaterial) {
        return advance(current, { ...THINKING, headline: '자료를 들고 돌아오고 있어요' }, { gathered, isCarrying: true, say: `가져온 자료: ${activity.tag}` })
      }

      return advance(current, THINKING, { gathered, say: lastMaterial === '' ? '' : `${lastMaterial} 내용을 바탕으로 생각하고 있어요` })
    })

    return ran
  })

  on('classic.StopFailure', async ($, e, next) => {
    // 연결이 끊겨서 실패했다면 오류 안내 대신 우주선 게임을 보여준다
    if (await checkConnection($)) await showSituation($, situationForError(e.error, e.error_details ?? ''))

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)

    running.clear()
    longWaitTimer?.cancel()
    await update($, scene, current => ({ ...current, isTakingLong: false, from: current.station }))
    if (e.reason === 'answer' && e.answer !== '') {
      // 답변을 받았으니 인터넷은 되는 것이다. 실패한 것은 확인 주소뿐이다
      if (didLastProbeFail) isProbeBlocked = true
      if ((await read($, situation)).kind === 'offline' && !isOfflineDemo) await leaveOffline($)
      await update($, report, () => ({ ...NO_REPORT, status: 'ready', answer: e.answer }))
      await update($, scene, current => advance(current, SUBMITTING, { say: `${Math.round(e.durationMs / 1000)}초 걸렸어요. 보고서를 열어 보세요` }))
    } else if (e.reason === 'refusal') {
      await showSituation($, situationForRefusal(e.refusal.explanation))
    } else if (e.reason === 'error') {
      // 자세한 원인은 StopFailure가 알려 주므로 여기서는 아직 안내가 없을 때만 띄운다
      const { kind } = await read($, situation)
      if (kind === 'none') await showSituation($, situationForError('unknown'))
      // 게임 중이면 연결이 돌아온 뒤에 다시 시도할 수 있게 안내를 남겨 둔다
      else if (kind === 'offline' && !isOfflineDemo) beforeOffline = situationForError('unknown')
    } else {
      await update($, report, () => NO_REPORT)
      await update($, scene, current =>
        advance(current, e.reason === 'aborted' ? { ...AT_DESK, mode: 'idle', headline: '하던 일을 멈췄어요' } : INITIAL),
      )
    }

    return next(e)
  })

  on('ui.message', async ($, e, next) => {
    const { control } = (e.data ?? {}) as { control?: string }
    if (typeof control === 'string') await controlOfflineGame($, control)

    return next(e)
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const { status } = await read($, report)
    const isLocked = canHide && status !== 'none' && status !== 'open'
    if (!isLocked || visible.has(e.requestId)) {
      visible.add(e.requestId)

      return next(e)
    }
    hidden.add(e.requestId)
    const { Text } = $.ui.resolve(e)

    return <Text dimColor>{tr('답변은 보고서로 제출돼요. 사무실 패널에서 열 수 있어요 (/office)')}</Text>
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await settleLocale($)
    const current = await read($, scene)
    const paper = await read($, report)
    const chosen = await read($, plan)
    const lines = await read($, log)
    const trouble = await read($, situation)
    const table = $.ui.resolve(e)
    const { Box, Text, Button, Markdown, Link } = table
    const Client = 'Client' in table ? table.Client : undefined

    const controls = (
      <Box flexDirection="column" gap={1}>
        {paper.status === 'ready' && (
          <Box flexDirection="column">
            <Button variant="primary" label={tr('보고서 열기')} onPress={() => void pressReport($)} />
            <Text dimColor>{tr(chosen === 'paid' ? '유료 고객은 바로 열려요' : '무료 고객은 광고를 본 뒤 열려요')}</Text>
          </Box>
        )}
        {paper.status === 'ad' && (
          <Box flexDirection="column" borderStyle="round" padding={1}>
            <Text dimColor>{tr('광고 자리 (시험용)')}</Text>
            <Text bold>{tr(`${paper.adLeft}초 뒤에 보고서가 열려요`)}</Text>
            <Button label={tr('취소')} onPress={() => void cancelAd($)} />
          </Box>
        )}
        {paper.status === 'limit' && <Text>{tr('오늘 볼 수 있는 광고를 모두 봤어요. 유료로 바꾸거나 내일 다시 열어 주세요.')}</Text>}
        {paper.status === 'open' && (
          <Box flexDirection="column">
            <Markdown text={paper.answer} />
            <Button label={tr('닫기')} onPress={() => void closeReport($)} />
          </Box>
        )}
      </Box>
    )

    if (trouble.kind === 'offline' && 'Svg' in table && Client !== undefined) {
      const { Svg } = table
      const flight = await read($, game)
      const drawn = renderGame(flight, locale)
      const width = Math.min(GAME_MAX_WIDTH, e.props.bodyColumns * CELL_PIXELS)

      return (
        <Box flexDirection="column" gap={1}>
          <Text dimColor>● {tr(presenceLabel(isOfflineDemo ? presenceOf(current) : 'offline'))}</Text>
          <Text bold>{tr(trouble.title)}</Text>
          <Text dimColor>{tr(trouble.detail)}</Text>
          <Svg source={drawn.source} alt={tr(`우주선 게임: 고도 ${flight.score}`)} width={width} height={Math.round((width * SCENE_HEIGHT) / SCENE_WIDTH)} />
          <Box flexDirection="row" gap={1}>
            <Button key="game-left" label={tr('← 왼쪽')} onPress={() => void controlOfflineGame($, 'left')} />
            <Button key="game-launch" variant="primary" label={tr('발사')} onPress={() => void controlOfflineGame($, 'launch')} />
            <Button key="game-right" label={tr('오른쪽 →')} onPress={() => void controlOfflineGame($, 'right')} />
          </Box>
          {isOfflineDemo && <Button key="game-stop" label={tr('게임 그만하기')} onPress={() => void stopPlaying($)} />}
          <Client key="spaceship" module="./game-view.tsx" props={{ locale: String(locale) }} />
          {/* 게임 중에도 받아 둔 보고서는 열 수 있어야 한다 */}
          {controls}
        </Box>
      )
    }

    const choices = trouble.choices.length > 0 && (
      <Box flexDirection="column" gap={1} width={CHOICE_COLUMNS} flexShrink={0}>
        <Text bold>{tr('어떻게 할까요?')}</Text>
        {trouble.choices.map((choice, index) => {
          const label = `${letterOf(index)}. ${tr(choice.label)}`

          return choice.id === 'topup'
            ? <Link href={String(options.topUpUrl)} label={label} />
            : <Button key={choice.id} label={label} onPress={() => void choose($, choice.id)} />
        })}
      </Box>
    )

    if (e.surface === 'terminal') {
      return (
        <Box flexDirection="column">
          <Text dimColor>● {tr(presenceLabel(trouble.kind === 'offline' && !isOfflineDemo ? 'offline' : presenceOf(current)))}</Text>
          <Text bold>A: {tr(current.headline)}</Text>
          {showsLongWait(current) && <Text>{tr(LONG_WAIT_LINE)}</Text>}
          {(current.say || current.tag) !== '' && <Text dimColor>{tr(current.say) || current.tag}</Text>}
          {lines.map(line => <Text dimColor>{translateLogLine(locale, line)}</Text>)}
          {choices}
          {controls}
        </Box>
      )
    }

    const { Svg } = $.ui.resolve(e)
    const drawn = renderScene(current, locale)
    // 선택지가 있으면 오른쪽에 자리를 남겨 두고 그림을 줄인다
    const room = (e.props.bodyColumns - (choices ? CHOICE_COLUMNS + 2 : 0)) * CELL_PIXELS
    const fit = room > 0 ? Math.min(1, room / drawn.width) : 1

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2} alignItems="center">
          <Svg source={drawn.source} alt={`${tr(`캐릭터 A: ${tr(current.headline)}`)} (${tr(presenceLabel(presenceOf(current)))})`} width={Math.round(drawn.width * fit)} height={Math.round(drawn.height * fit)} isInteractive />
          {choices}
        </Box>
        {current.mode === 'sleep' && Client !== undefined && (
          <Button key="play-while-asleep" variant="primary" label={tr('자는 동안 우주선 게임 하기')} onPress={() => void playWhileAsleep($)} />
        )}
        {controls}
      </Box>
    )
  })
}
