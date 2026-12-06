import { describe, expect, mock, test } from 'claude-code/testing'

const PANE = {
  component: 'Pane',
  requestId: 'office-buddy',
  props: { title: '사무실', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { top: 0, bodyRows: 40, contentRows: 40 } },
  viewport: { columns: 120, rows: 40 },
} as never
// 게임 틱을 수백 번 돌리므로 느린 PC에서는 기본 제한 5초를 넘길 수 있다
const SLOW_PC = { timeoutMs: 30000 }
const PROBE_MS = 20100
const REACHED = { value: { status: 404, ok: false, headers: {}, text: '' } }
// 실제 엔진의 오류 문구와 같은 모양을 만든다
const NO_NETWORK = { deny: '(https://api.anthropic.com/) failed: ENOTFOUND' }
const POLICY = { deny: 'blocked by organization policy' }

// 세션 시작까지 돌려서 연결 확인과 게임 타이머가 실제로 돌게 한다
const started = async ($: any, on: any, answer: () => unknown) => {
  on('turn.start', (_: unknown, e: { turnId?: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: {} }))
  on('session.model', () => ({ value: 'claude-opus' }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('http.fetch', answer)
  mock.store(on)
  const clock = mock.clock(on)
  await $.session.start({ source: 'startup', cwd: 'C:/x' })
  const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) })

  return { clock, ui }
}
const hasGame = async (ui: any) => (await ui.find({ type: 'Client' })) !== undefined
const labels = async (ui: any) => (await ui.findAll({ type: 'Button' })).map((button: any) => button.props.label as string)
const finishAnswer = async ($: any) => {
  await $.turn.start({ text: 'x', turnId: 't' })
  await $.turn.complete({ reason: 'answer', answer: 'ANSWER', durationMs: 1000 })
}

describe('연결 확인', () => {
  test('끊기면 게임이 뜨고 돌아오면 닫힌다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = NO_NETWORK
    const { clock, ui } = await started($, on, () => answer)
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    answer = REACHED
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(false)
    await ui.unmount()
  })

  test('시연을 한 뒤의 실제 끊김도 연결이 돌아오면 닫힌다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = REACHED
    const { clock, ui } = await started($, on, () => answer)
    await $.command.run({ command: 'office-demo', args: 'offline' })
    await finishAnswer($)
    answer = NO_NETWORK
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    answer = REACHED
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(false)
    await ui.unmount()
  })

  test('시연 중에는 인터넷이 되어도 게임을 닫지 않는다', SLOW_PC, async ($: any, on: any) => {
    const { clock, ui } = await started($, on, () => REACHED)
    await $.command.run({ command: 'office-demo', args: 'offline' })
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    await ui.unmount()
  })

  test('정책으로 거절당한 것은 끊김이 아니다', SLOW_PC, async ($: any, on: any) => {
    const { clock, ui } = await started($, on, () => POLICY)
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(false)
    await ui.unmount()
  })

  test('확인 주소만 막힌 네트워크에서 답변을 받으면 게임을 닫고 다시 띄우지 않는다', SLOW_PC, async ($: any, on: any) => {
    const { clock, ui } = await started($, on, () => NO_NETWORK)
    await $.turn.start({ text: 'x', turnId: 't' })
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    await $.turn.complete({ reason: 'answer', answer: 'ANSWER', durationMs: 1000 })
    expect(await hasGame(ui)).toBe(false)
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(false)
    expect((await labels(ui)).length).toBe(1)
    await ui.unmount()
  })

  test('게임 중에도 받아 둔 보고서를 열 수 있다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = REACHED
    const { clock, ui } = await started($, on, () => answer)
    await finishAnswer($)
    const [openReport] = await labels(ui)
    answer = NO_NETWORK
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    expect((await labels(ui)).includes(openReport)).toBe(true)
    await ui.unmount()
  })

  test('오류 안내 중에 끊겼다 돌아오면 선택지가 그대로 있다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = REACHED
    const { clock, ui } = await started($, on, () => answer)
    await $.command.run({ command: 'office-demo', args: 'error' })
    answer = NO_NETWORK
    await clock.advance(PROBE_MS)
    expect(await ui.find({ key: 'retry' })).toBeUndefined()
    answer = REACHED
    await clock.advance(PROBE_MS)
    expect(await ui.find({ key: 'retry' })).toBeDefined()
    await ui.unmount()
  })

  test('끊긴 채로 요청이 실패하면 돌아온 뒤 다시 시도할 수 있다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = NO_NETWORK
    const { clock, ui } = await started($, on, () => answer)
    await $.turn.start({ text: 'x', turnId: 't' })
    await clock.advance(PROBE_MS)
    await $.turn.complete({ reason: 'error', answer: '', durationMs: 1000 })
    expect(await hasGame(ui)).toBe(true)
    answer = REACHED
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(false)
    expect(await ui.find({ key: 'retry' })).toBeDefined()
    await ui.unmount()
  })
})

describe('게임 입력', () => {
  test('게임이 한 칸 진행하는 사이에 누른 키가 사라지지 않는다', SLOW_PC, async ($: any, on: any) => {
    let pressDuringRead: (() => Promise<unknown>) | undefined
    // 게임 상태를 읽어 간 직후, 틱이 값을 쓰기 전에 키를 누른다
    on('state.get', async (_: unknown, e: unknown, next: any) => {
      const held = await next(e)
      if (pressDuringRead && JSON.stringify(e).includes('"game"')) {
        const press = pressDuringRead
        pressDuringRead = undefined
        await press()
      }

      return held
    })
    const { clock, ui } = await started($, on, () => REACHED)
    await $.command.run({ command: 'office-demo', args: 'offline' })
    await ui.press({ key: 'game-launch' })
    const shipX = async () => /translate\(([\d.]+) 528\) scale\(6\)/.exec((await ui.find({ type: 'Svg' })).props.source)?.[1]
    const from = await shipX()
    let didPress = false
    pressDuringRead = async () => {
      didPress = true
      await ui.press({ key: 'game-right' })
    }
    await clock.advance(66)
    await clock.advance(264)
    expect(didPress).toBe(true)
    expect((await shipX()) === from).toBe(false)
    await ui.unmount()
  })
})

describe('할 일이 없으면 잔다', () => {
  test('1분쯤 쉬면 침대에서 자고, 게임 중에는 자러 가지 않는다', SLOW_PC, async ($: any, on: any) => {
    let answer: unknown = REACHED
    const { clock, ui } = await started($, on, () => answer)
    const said = async () => ((await ui.find({ type: 'Svg' })) as any).props.alt as string
    await clock.advance(40000)
    expect((await said()).includes('잠깐 쉬고 있어요') || (await said()).includes('Taking a short break')).toBe(true)
    await clock.advance(31000)
    expect((await said()).includes('자고 있어요') || (await said()).includes('taking a nap')).toBe(true)
    answer = NO_NETWORK
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    await ui.unmount()
  })

  test('자는 동안 버튼을 누르면 게임을 하고, 그만하면 다시 자는 모습이다', SLOW_PC, async ($: any, on: any) => {
    const { clock, ui } = await started($, on, () => REACHED)
    expect(await ui.find({ key: 'play-while-asleep' })).toBeUndefined()
    await clock.advance(71000)
    await ui.press({ key: 'play-while-asleep' })
    expect(await hasGame(ui)).toBe(true)
    // 인터넷이 멀쩡해도 게임이 닫히지 않는다
    await clock.advance(PROBE_MS)
    expect(await hasGame(ui)).toBe(true)
    await ui.press({ key: 'game-stop' })
    expect(await hasGame(ui)).toBe(false)
    expect(await ui.find({ key: 'play-while-asleep' })).toBeDefined()
    await ui.unmount()
  })

  test('게임 중에 새 요청이 오면 게임을 닫고 일하러 간다', SLOW_PC, async ($: any, on: any) => {
    const { clock, ui } = await started($, on, () => REACHED)
    await clock.advance(71000)
    await ui.press({ key: 'play-while-asleep' })
    await $.turn.start({ text: 'x', turnId: 't' })
    expect(await hasGame(ui)).toBe(false)
    expect(await ui.find({ key: 'play-while-asleep' })).toBeUndefined()
    await ui.unmount()
  })
})
