import { describe, expect, test } from 'claude-code/testing'

import { activityFor, advance, fallAsleep, INITIAL, presenceOf, renderScene, SLEEPING } from './scene'

describe('activityFor', () => {
  test('웹 검색은 도서관으로 간다', async () => {
    const activity = activityFor('WebSearch', { query: '조리원' })
    expect(activity.station).toBe('library')
    expect(activity.tag).toBe('조리원')
  })

  test('WebFetch는 호스트를 섹터로 쓴다', async () => {
    expect(activityFor('WebFetch', { url: 'https://example.com/a/b' }).tag).toBe('example.com')
  })

  test('파일 경로는 파일 이름만 보여준다', async () => {
    expect(activityFor('Read', { file_path: 'C:\\a\\b\\c.ts' }).tag).toBe('c.ts')
  })
})

describe('advance', () => {
  test('자리를 옮기면 걸어온 곳을 기억한다', async () => {
    const moved = advance(INITIAL, activityFor('WebSearch', { query: 'q' }))
    expect(moved.from).toBe('desk')
    expect(moved.station).toBe('library')
  })

  test('같은 활동이면 걷기를 다시 시작하지 않는다', async () => {
    const moved = advance(INITIAL, activityFor('WebSearch', { query: 'q' }))
    expect(advance(moved, activityFor('WebSearch', { query: 'q' })).from).toBe('desk')
  })

  test('자리와 작업이 같아도 문구는 새것으로 바뀐다', async () => {
    const stopped = { ...INITIAL, headline: '하던 일을 멈췄어요' }
    expect(advance(stopped, INITIAL).headline).toBe(INITIAL.headline)
  })

  test('처음 상태로 돌아가도 복장은 그대로다', async () => {
    const working = advance({ ...INITIAL, outfit: 'suit' }, activityFor('WebSearch', { query: 'q' }))
    expect(advance(working, INITIAL).outfit).toBe('suit')
  })
})

describe('기다려 달라는 말', () => {
  const LINE = '잠시만 더 기다려주세요'
  const working = { ...INITIAL, mode: 'run' as const, isTakingLong: true }

  test('일하는 중이면 하던 설명과 함께 보이고 답을 기다리거나 끝났으면 안 보인다', async () => {
    const drawn = renderScene({ ...working, say: '서버 로그를 확인할게요' }).source
    expect(drawn.includes(LINE)).toBe(true)
    expect(drawn.includes('서버 로그를')).toBe(true)
    expect(renderScene({ ...working, mode: 'write' }).source.includes(LINE)).toBe(true)
    for (const mode of ['ask', 'report', 'idle', 'error', 'home'] as const) expect(renderScene({ ...working, mode }).source.includes(LINE)).toBe(false)
    expect(renderScene({ ...working, isTakingLong: false }).source.includes(LINE)).toBe(false)
  })

  test('다른 작업으로 옮겨 가도 유지되고 쉬는 상태로 돌아가면 풀린다', async () => {
    expect(advance(working, activityFor('Read', { file_path: 'a.ts' })).isTakingLong).toBe(true)
    expect(advance(working, INITIAL).isTakingLong).toBe(false)
  })
})

describe('renderScene', () => {
  test('도구 입력의 특수문자를 이스케이프한다', async () => {
    const scene = advance(INITIAL, activityFor('WebSearch', { query: '<script>' }))
    expect(renderScene(scene).source.includes('<script>')).toBe(false)
  })

  test('XML에 넣을 수 없는 글자는 빼고 나머지는 그대로 그린다', async () => {
    const drawn = renderScene({ ...INITIAL, say: `빨간\u001b[31m글자\u0001 \ud83d끝 😀` }).source
    expect(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(drawn)).toBe(false)
    expect(/[\ud800-\udfff]/u.test(drawn)).toBe(false)
    expect(drawn.includes('빨간글자 끝 😀')).toBe(true)
  })

  test('움직임 줄이기용 그림에는 움직임이 없고 같은 말이 보인다', async () => {
    for (const mode of ['idle', 'think', 'search', 'read', 'edit', 'run', 'delegate', 'ask', 'write', 'report', 'error', 'home', 'phone', 'sleep'] as const) {
      const { source } = renderScene({ ...INITIAL, station: 'server', from: 'desk', mode, say: '확인할게요' })
      const [moving, still] = source.split('<g class="office-still" display="none">') as [string, string]
      expect(/<animate|<set/.test(moving)).toBe(true)
      expect(/<animate|<set|opacity="0"|dashoffset="[^0]/.test(still)).toBe(false)
      if (mode !== 'write') expect(still.includes('확인할게요')).toBe(true)
      expect(source.includes('prefers-reduced-motion')).toBe(true)
      expect(source.length < 131072).toBe(true)
    }
  })

  test('움직임 줄이기용 그림에서 퇴근하면 캐릭터가 없다', async () => {
    const still = renderScene({ ...INITIAL, station: 'door', mode: 'home' }).source.split('office-still" display')[1] ?? ''
    expect(still.includes('url(#head)')).toBe(false)
  })

  test('답변을 쓰는 동안에는 작게 그린다', async () => {
    const scene = advance(INITIAL, { station: 'desk', mode: 'write', headline: '', tag: '' })
    expect(renderScene(scene).width < renderScene(INITIAL).width).toBe(true)
  })
})

describe('할 일이 없으면 잔다', () => {
  test('책상에서 쉬고 있으면 침대로 가서 잔다', async () => {
    const asleep = fallAsleep(INITIAL)
    expect([asleep.station, asleep.from, asleep.mode, asleep.headline]).toEqual(['bed', 'desk', 'sleep', SLEEPING.headline])
    expect(renderScene(asleep, 'en').source.includes('Nothing to do, taking a nap')).toBe(true)
  })

  test('일하는 중이거나 보고서를 들고 있거나 멈춘 직후면 깨어 있다', async () => {
    for (const busy of [advance(INITIAL, activityFor('Read', { file_path: 'a.ts' })), advance(INITIAL, { station: 'front', mode: 'report', headline: '보고서를 가져왔어요', tag: '' }), advance(INITIAL, { station: 'desk', mode: 'idle', headline: '하던 일을 멈췄어요', tag: '' })]) {
      expect(fallAsleep(busy)).toBe(busy)
    }
  })

  test('새 일이 오면 침대에서 일어나 걸어 나오고 복장은 그대로다', async () => {
    const woke = advance(fallAsleep({ ...INITIAL, outfit: 'suit' }), activityFor('Bash', { command: 'npm test' }))
    expect([woke.from, woke.station, woke.outfit]).toEqual(['bed', 'server', 'suit'])
    const { source } = renderScene(woke)
    expect(source.includes('<text') && !source.includes('>z\n')).toBe(true)
  })

  test('자는 동안에는 기다려 달라는 말을 하지 않는다', async () => {
    expect(renderScene({ ...fallAsleep(INITIAL), isTakingLong: true }).source.includes('잠시만 더 기다려주세요')).toBe(false)
  })
})

describe('생각하는 동안', () => {
  test('생각 구름과 깜빡이는 점이 보이고, 일을 시작하면 사라진다', async () => {
    const thinking = advance(INITIAL, { station: 'desk', mode: 'think', headline: '다음 할 일을 정리하고 있어요', tag: '' })
    const { source } = renderScene(thinking)
    const [moving, still] = source.split('<g class="office-still" display="none">') as [string, string]
    expect((moving.match(/r="2" fill="#191919"><animate/g) ?? []).length).toBe(3)
    expect((still.match(/r="2" fill="#191919"/g) ?? []).length).toBe(3)
    expect(renderScene(advance(thinking, activityFor('Read', { file_path: 'a.ts' }))).source.includes('r="2" fill="#191919"><animate')).toBe(false)
  })
})

describe('책상에서 쉬는 동안', () => {
  test('둘러보고 기지개를 켜며, 일하거나 잘 때는 하지 않는다', async () => {
    const loops = (source: string) => (source.split('<g class="office-still"')[0]!.match(/dur="12s"/g) ?? []).length
    // 팔 둘의 x2와 y2, 그리고 눈
    expect(loops(renderScene(INITIAL).source)).toBe(5)
    for (const busy of [advance(INITIAL, activityFor('Read', { file_path: 'a.ts' })), fallAsleep(INITIAL)]) expect(loops(renderScene(busy).source)).toBe(0)
  })

  test('자리로 걸어 돌아온 다음에 시작한다', async () => {
    const back = advance(advance(INITIAL, activityFor('Bash', { command: 'npm test' })), INITIAL)
    expect(/dur="12s" begin="0s"/.test(renderScene(back).source.split('<g class="office-still"')[0]!)).toBe(false)
  })
})

describe('상태 표시', () => {
  test('쉬면 온라인, 일하면 작업 중, 자면 자리 비움, 퇴근하면 오프라인이다', async () => {
    for (const mode of ['idle', 'ask', 'report', 'error'] as const) expect(presenceOf({ mode })).toBe('online')
    for (const mode of ['think', 'search', 'read', 'edit', 'run', 'delegate', 'write'] as const) expect(presenceOf({ mode })).toBe('busy')
    expect(presenceOf({ mode: 'sleep' })).toBe('away')
    for (const mode of ['home', 'phone'] as const) expect(presenceOf({ mode })).toBe('offline')
  })

  test('이름표가 고른 언어로 움직이는 그림과 멈춘 그림에 모두 보인다', async () => {
    const asleep = fallAsleep(INITIAL)
    for (const [scene, ko, en] of [[INITIAL, '온라인', 'Online'], [asleep, '자리 비움', 'Away'], [{ ...INITIAL, mode: 'write' as const }, '작업 중', 'Busy'], [{ ...INITIAL, station: 'door' as const, mode: 'home' as const }, '오프라인', 'Offline']] as const) {
      expect(renderScene(scene).source.split(`>${ko}</text>`).length).toBe(3)
      expect(renderScene(scene, 'en').source.split(`>${en}</text>`).length).toBe(3)
    }
  })
})
