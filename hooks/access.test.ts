import { describe, expect, test } from 'claude-code/testing'

import type { AccessRequest } from './access'
import { DEFAULT_POLICY, dayOf, decideAccess, recordAccess } from './access'

const NOW = new Date(2026, 10, 1, 12).getTime()
const DAY = 24 * 60 * 60 * 1000
const FREE: AccessRequest = {
  subscription: { plan: 'free', status: 'active' },
  isUnlocked: false,
  isAdAvailable: true,
  usage: { day: dayOf(NOW), freeReports: 0, adsWatched: 0 },
  now: NOW,
}
const paid = (status: 'active' | 'past_due' | 'canceled', paidUntil: number): AccessRequest => ({
  ...FREE,
  subscription: { plan: 'paid', status, paidUntil },
})

describe('decideAccess', () => {
  test('무료 고객은 광고를 본다', async () => {
    expect(decideAccess(FREE).kind).toBe('ad')
  })

  test('유료 고객은 광고 없이 연다', async () => {
    expect(decideAccess(paid('active', NOW + DAY))).toEqual({ kind: 'open', reason: 'paid' })
  })

  test('결제 실패 후 유예 기간에는 유료로 본다', async () => {
    expect(decideAccess(paid('past_due', NOW - DAY)).kind).toBe('open')
  })

  test('유예 기간이 지나면 광고를 본다', async () => {
    expect(decideAccess(paid('past_due', NOW - 4 * DAY)).kind).toBe('ad')
  })

  test('해지한 고객은 광고를 본다', async () => {
    expect(decideAccess(paid('canceled', NOW + DAY)).kind).toBe('ad')
  })

  test('이미 연 보고서는 광고를 다시 보지 않는다', async () => {
    expect(decideAccess({ ...FREE, isUnlocked: true }).kind).toBe('open')
  })

  test('광고가 없으면 답변을 막지 않는다', async () => {
    expect(decideAccess({ ...FREE, isAdAvailable: false })).toEqual({ kind: 'open', reason: 'no-ad-available' })
  })

  test('하루 광고 한도를 넘으면 유료 전환을 안내한다', async () => {
    const usage = { ...FREE.usage, adsWatched: DEFAULT_POLICY.maxAdsPerDay }
    expect(decideAccess({ ...FREE, usage }).kind).toBe('upgrade')
  })

  test('날짜가 바뀌면 광고 한도가 초기화된다', async () => {
    const usage = { day: dayOf(NOW - DAY), freeReports: 0, adsWatched: DEFAULT_POLICY.maxAdsPerDay }
    expect(decideAccess({ ...FREE, usage }).kind).toBe('ad')
  })
})

describe('recordAccess', () => {
  test('광고를 끝까지 본 횟수를 센다', async () => {
    expect(recordAccess(FREE.usage, { kind: 'ad', seconds: 5 }, NOW).adsWatched).toBe(1)
  })
})
