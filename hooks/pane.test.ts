import { describe, expect, mock, test } from 'claude-code/testing'

import { systemLocale, translate } from './i18n'

const tr = (text: string) => translate(systemLocale(), text)

const PANE = {
  component: 'Pane',
  requestId: 'office-buddy',
  props: { title: '사무실', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { top: 0, bodyRows: 40, contentRows: 40 } },
  viewport: { columns: 120, rows: 40 },
} as never

const HANGUL = /[가-힣]/
const textsOf = (tree: unknown): string => JSON.stringify(tree)

describe('패널의 언어', () => {
  test('언어를 영어로 정하면 사무실과 명령 응답이 영어로 나온다', { options: { language: 'en' } }, async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    const drawn = (await ui.find({ type: 'Svg' })) as unknown as { props: { source: string; alt: string } }
    expect(drawn.props.alt).toBe('Character A: Taking a short break (Online)')
    expect(drawn.props.source.includes('Taking a short break')).toBe(true)
    expect(HANGUL.test(drawn.props.source)).toBe(false)
    const answer = (await $.command.run({ command: 'office-demo', args: 'unknown' } as never)) as { text?: string }
    expect(answer.text).toBe('Enter one of `/office-demo offline`, `home`, `error` or `clear`.')
    await ui.unmount()
  })

  test('영어 설정에서 게임 화면과 버튼이 모두 영어다', { options: { language: 'en' } }, async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'offline' } as never)
    const drawn = (await ui.find({ type: 'Svg' })) as unknown as { props: { source: string; alt: string } }
    expect(drawn.props.source.includes('Ready for liftoff')).toBe(true)
    expect(HANGUL.test(drawn.props.source)).toBe(false)
    expect(drawn.props.alt).toBe('Rocket game: altitude 0')
    const launchButton = (await ui.find({ key: 'game-launch' })) as unknown as { props: { label: string } }
    expect(launchButton.props.label).toBe('Launch')
    await ui.unmount()
  })

  test('일본어 설정에서 오류 안내와 선택지가 일본어다', { options: { language: 'ja' } }, async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'error' } as never)
    const retry = (await ui.find({ key: 'retry' })) as unknown as { props: { label: string } }
    expect(retry.props.label).toBe('A. もう一度試す')
    await ui.unmount()
  })

  test('터미널 화면도 고른 언어로 나온다', { options: { language: 'de' } }, async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'terminal', ...(PANE as object) } as never)
    const texts = textsOf(await ui.findAll({ type: 'Text' } as never))
    expect(texts.includes('Online')).toBe(true)
    expect(texts.includes('Mache kurz Pause')).toBe(true)
    await ui.unmount()
  })

  test('터미널의 작업 기록도 고른 언어로 나오고 파일 이름은 그대로다', { options: { language: 'en' } }, async ($, on) => {
    const register = on as unknown as (event: string, hook: (...args: unknown[]) => unknown) => void
    register('turn.start', (_, e) => ({ turnId: (e as { turnId: string }).turnId }))
    register('tool.call', () => ({ result: { isError: false, content: [] } }))
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'terminal', ...(PANE as object) } as never)
    await $.turn.start({ text: 'x', turnId: 't' } as never)
    await $.tool.call({ tool: 'Read', tool_use_id: 'u1', file_path: 'src/로그인.ts' } as never)
    const texts = textsOf(await ui.findAll({ type: 'Text' } as never))
    expect(texts.includes('Reading a file · 로그인.ts')).toBe(true)
    expect(texts.includes('파일을 읽고 있어요')).toBe(false)
    await ui.unmount()
  })

  test('모드에서 고른 언어로 명령 응답이 나온다', { options: { language: 'es' } }, async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    const answer = (await $.command.run({ command: 'office-demo', args: 'unknown' } as never)) as { text?: string }
    expect(answer.text).toBe('Escribe `/office-demo offline`, `home`, `error` o `clear`.')
    await ui.unmount()
  })
})

describe('오래 걸리는 작업', () => {
  const LINE = tr('잠시만 더 기다려주세요')
  const shown = async (ui: { find: (q: never) => Promise<unknown> }) => ((await ui.find({ type: 'Svg' } as never)) as { props: { source: string } }).props.source
  const standIns = (on: never) => {
    const register = on as (event: string, hook: (first: unknown, e: { turnId?: string }) => unknown) => void
    register('turn.start', (_, e) => ({ turnId: e.turnId }))
    register('turn.complete', () => ({ text: '' }))

    return mock.clock(on)
  }

  test('1분이 지나야 기다려 달라는 말이 나오고 끝나면 사라진다', async ($, on) => {
    const clock = standIns(on as never)
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.turn.start({ text: 'x', turnId: 't' } as never)
    await clock.advance(59000)
    expect((await shown(ui as never)).includes(LINE)).toBe(false)
    await clock.advance(2000)
    expect((await shown(ui as never)).includes(LINE)).toBe(true)
    await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 61000 } as never)
    expect((await shown(ui as never)).includes(LINE)).toBe(false)
    await ui.unmount()
  })

  test('1분 안에 끝나면 나오지 않고 다음 요청에 이어지지 않는다', async ($, on) => {
    const clock = standIns(on as never)
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.turn.start({ text: 'x', turnId: 't' } as never)
    await clock.advance(30000)
    await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 30000 } as never)
    await $.turn.start({ text: 'y', turnId: 'u' } as never)
    await clock.advance(45000)
    expect((await shown(ui as never)).includes(LINE)).toBe(false)
    await ui.unmount()
  })

  test('서브에이전트가 시작해도 시간을 다시 재지 않는다', async ($, on) => {
    const clock = standIns(on as never)
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.turn.start({ text: 'x', turnId: 't' } as never)
    await clock.advance(50000)
    await $.turn.start({ text: 'sub', turnId: 's', agentId: 'a1' } as never)
    await clock.advance(11000)
    expect((await shown(ui as never)).includes(LINE)).toBe(true)
    await ui.unmount()
  })

  test('터미널 화면에도 나온다', async ($, on) => {
    const clock = standIns(on as never)
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'terminal', ...(PANE as object) } as never)
    await $.turn.start({ text: 'x', turnId: 't' } as never)
    await clock.advance(61000)
    const texts = (await ui.findAll({ type: 'Text' } as never)) as unknown[]
    expect(JSON.stringify(texts).includes(LINE)).toBe(true)
    await ui.unmount()
  })
})

describe('패널', () => {
  test('데스크톱에서 사무실 그림을 그린다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.unmount()
  })

  test('오류가 나면 선택지 버튼을 보여 주고 고르면 닫힌다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'error' } as never)
    expect(await ui.find({ key: 'retry' })).toBeDefined()
    await ui.press({ key: 'dismiss' })
    expect(await ui.find({ key: 'retry' })).toBeUndefined()
    await ui.unmount()
  })

  test('토큰이 떨어지면 전화 버튼이 있고 전화하면 충전 선택지가 나온다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'home' } as never)
    await ui.press({ key: 'call' })
    expect(await ui.find({ type: 'Link' })).toBeDefined()
    expect(await ui.find({ key: 'hangup' })).toBeDefined()
    await ui.unmount()
  })

  test('연결이 끊기면 사무실과 같은 그림으로 게임을 띄운다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'offline' } as never)
    const drawn = (await ui.find({ type: 'Svg' })) as unknown as { props: { source: string; alt: string } }
    expect(drawn.props.alt).toBe(tr('우주선 게임: 고도 0'))
    expect(drawn.props.source.includes(tr('출발 준비가 끝났어요'))).toBe(true)
    expect(drawn.props.source.length < 131072).toBe(true)
    expect(await ui.find({ type: 'Client' })).toBeDefined()
    expect(await ui.find({ key: 'game-left' })).toBeDefined()
    expect(await ui.find({ key: 'game-right' })).toBeDefined()
    await ui.unmount()
  })

  test('발사 버튼을 누르면 게임이 시작된다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'offline' } as never)
    await ui.press({ key: 'game-launch' })
    const drawn = (await ui.find({ type: 'Svg' })) as unknown as { props: { source: string } }
    expect(drawn.props.source.includes(tr('출발 준비가 끝났어요'))).toBe(false)
    await ui.unmount()
  })

  test('시연을 끝내면 사무실로 돌아온다', async $ => {
    const ui = await $.ui.mount({ plugin: 'office-buddy', surface: 'desktop', ...(PANE as object) } as never)
    await $.command.run({ command: 'office-demo', args: 'offline' } as never)
    await $.command.run({ command: 'office-demo', args: 'clear' } as never)
    expect(await ui.find({ type: 'Client' })).toBeUndefined()
    const drawn = (await ui.find({ type: 'Svg' })) as unknown as { props: { alt: string } }
    expect(drawn.props.alt.startsWith(tr('캐릭터 A: X').replace('X', ''))).toBe(true)
    await ui.unmount()
  })
})
