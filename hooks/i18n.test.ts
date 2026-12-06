import { describe, expect, test } from 'claude-code/testing'

import { localeFromSetting, LOCALES, pickLocale, textWidth, translate, translationRows } from './i18n'
import { INITIAL, renderScene } from './scene'
import { newGame } from './game'
import { renderGame } from './game-scene'

const HEADLINE_ROOM = 22

describe('언어 고르기', () => {
  test('지역 표기가 붙어도 언어를 찾는다', async () => {
    expect(pickLocale(['ko-KR'])).toBe('ko')
    expect(pickLocale(['en_US.UTF-8'])).toBe('en')
    expect(pickLocale(['zh-Hans-CN'])).toBe('zh')
    expect(pickLocale(['PT-br', 'FR-ca'])).toBe('fr')
  })

  test('없는 언어는 다음 후보로 넘어가고 모두 없으면 영어다', async () => {
    expect(pickLocale(['vi', 'ja'])).toBe('ja')
    expect(pickLocale(['vi'])).toBe('en')
    expect(pickLocale([])).toBe('en')
    expect(pickLocale([undefined, '', null])).toBe('en')
  })
})

describe('Claude Code 언어 설정 읽기', () => {
  test('언어 이름과 코드를 모두 알아듣는다', async () => {
    expect(localeFromSetting('japanese')).toBe('ja')
    expect(localeFromSetting('Japanese')).toBe('ja')
    expect(localeFromSetting('日本語')).toBe('ja')
    expect(localeFromSetting('한국어')).toBe('ko')
    expect(localeFromSetting('Français')).toBe('fr')
    expect(localeFromSetting('zh-CN')).toBe('zh')
    expect(localeFromSetting('de')).toBe('de')
  })

  test('모르는 값이나 자동은 다음 후보로 넘긴다', async () => {
    expect(localeFromSetting('auto')).toBeUndefined()
    expect(localeFromSetting('vietnamese')).toBeUndefined()
    expect(localeFromSetting(undefined)).toBeUndefined()
    expect(localeFromSetting(5)).toBeUndefined()
  })
})

describe('번역', () => {
  test('모든 문구에 모든 언어의 번역이 있다', async () => {
    for (const row of translationRows) {
      expect(row.length).toBe(LOCALES.length)
      row.forEach(text => expect(text.trim().length > 0).toBe(true))
      expect(row[1] === row[0]).toBe(false)
    }
  })

  test('자리표시자가 모든 언어에 그대로 있다', async () => {
    for (const row of translationRows) {
      const holes = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join()
      row.forEach(text => expect(holes(text)).toBe(holes(row[0])))
    }
  })

  test('같은 원문이 두 번 등록되지 않았다', async () => {
    const sources = translationRows.map(row => row[0])
    expect(new Set(sources).size).toBe(sources.length)
  })

  test('값이 들어간 문구도 번역한다', async () => {
    expect(translate('en', 'WebFetch 도구를 쓰고 있어요')).toBe('Using the WebFetch tool')
    expect(translate('ja', '12초 걸렸어요. 보고서를 열어 보세요')).toBe('12秒かかりました。レポートを開いてください')
    expect(translate('de', '고도 5 · 최고 90')).toBe('Höhe 5 · Rekord 90')
  })

  test('사용자가 쓴 문장과 표에 없는 문장은 건드리지 않는다', async () => {
    expect(translate('en', '"로그인 고쳐줘"')).toBe('"로그인 고쳐줘"')
    expect(translate('en', 'src/파일.ts')).toBe('src/파일.ts')
    expect(translate('en', '')).toBe('')
  })

  test('한국어는 원문 그대로다', async () => {
    expect(translate('ko', '파일을 읽고 있어요')).toBe('파일을 읽고 있어요')
  })

  test('기다려 달라는 말이 어느 언어로도 말풍선 한 줄에 들어간다', async () => {
    for (const locale of LOCALES) expect(textWidth(translate(locale, '잠시만 더 기다려주세요')) <= HEADLINE_ROOM).toBe(true)
  })

  test('사무실 말풍선 제목이 어느 언어로도 잘리지 않는다', async () => {
    const headlines = ['잠깐 쉬고 있어요', '책장을 둘러보고 있어요', '서류를 정리하고 있어요', '작업대를 정돈하고 있어요', '회의 탁자에서 쉬고 있어요', '자료를 찾고 있어요', '글을 가져오고 있어요', '파일을 읽고 있어요', '문서를 뒤져보고 있어요', '매뉴얼을 보고 있어요', '파일을 고치고 있어요', '명령을 실행하고 있어요', '동료에게 일을 맡기고 있어요', '답을 기다리고 있어요', '웹페이지를 살펴보고 있어요', '다음 할 일을 정리하고 있어요', '답변을 쓰고 있어요', '보고서를 가져왔어요', '요청을 살펴보고 있어요', '자료를 들고 돌아오고 있어요', '하던 일을 멈췄어요', '문제가 생겨서 멈췄어요', '인터넷이 끊겼어요', '토큰이 떨어져서 퇴근했어요']
    for (const locale of LOCALES) {
      for (const headline of headlines) expect(textWidth(translate(locale, headline)) <= HEADLINE_ROOM).toBe(true)
    }
  })
})

describe('그림의 언어', () => {
  test('사무실 그림이 고른 언어로 나온다', async () => {
    expect(renderScene(INITIAL, 'en').source.includes('Taking a short break')).toBe(true)
    expect(renderScene(INITIAL, 'ja').source.includes('少し休憩しています')).toBe(true)
    expect(renderScene(INITIAL, 'en').source.includes('쉬고')).toBe(false)
  })

  test('번역에 든 특수문자도 그림을 깨지 않는다', async () => {
    const french = renderScene({ ...INITIAL, headline: '파일을 읽고 있어요' }, 'fr').source
    expect(french.includes("Lecture d'un fichier")).toBe(false)
    expect(french.includes('Lecture d&#39;un fichier')).toBe(true)
  })

  test('게임 그림이 고른 언어로 나오고 한국어가 남지 않는다', async () => {
    for (const locale of LOCALES) {
      if (locale === 'ko') continue
      const hangul = /[가-힣]/
      expect(hangul.test(renderGame(newGame(1), locale).source)).toBe(false)
      expect(hangul.test(renderGame({ ...newGame(1), status: 'crashed', score: 250 }, locale).source)).toBe(false)
      expect(hangul.test(renderGame({ ...newGame(1), status: 'arrived', score: 600 }, locale).source)).toBe(false)
    }
  })

  test('번역문의 특수문자가 게임 그림을 깨지 않는다', async () => {
    const source = renderGame({ ...newGame(1), status: 'arrived', score: 600 }, 'en').source
    expect(source.includes("Back to the office once you're online")).toBe(true)
    const ampersands = source.match(/&(?!#?\w+;)/g) ?? []
    expect(ampersands.length).toBe(0)
  })
})
