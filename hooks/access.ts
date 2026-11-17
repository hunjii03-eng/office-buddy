export type Subscription = {
  plan: 'free' | 'paid'
  status: 'active' | 'trialing' | 'past_due' | 'canceled'
  paidUntil?: number
}

export type Usage = { day: string; freeReports: number; adsWatched: number }

export type AccessPolicy = {
  adSeconds: number
  freeReportsPerDay: number
  maxAdsPerDay: number
  graceMs: number
}

export type AccessRequest = {
  subscription: Subscription
  isUnlocked: boolean
  isAdAvailable: boolean
  usage: Usage
  now: number
}

export type AccessDecision =
  | { kind: 'open'; reason: 'already-unlocked' | 'paid' | 'daily-free' | 'no-ad-available' }
  | { kind: 'ad'; seconds: number }
  | { kind: 'upgrade' }

export const DEFAULT_POLICY: AccessPolicy = {
  adSeconds: 5,
  freeReportsPerDay: 0,
  maxAdsPerDay: 20,
  graceMs: 3 * 24 * 60 * 60 * 1000,
}

const DAY_MS = 24 * 60 * 60 * 1000

export const dayOf = (now: number) => {
  const date = new Date(now)

  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export const isPaying = ({ plan, status, paidUntil }: Subscription, now: number, graceMs: number) => {
  if (plan !== 'paid') return false
  const until = paidUntil ?? now + DAY_MS
  if (status === 'active' || status === 'trialing') return now < until
  // 결제 실패 직후에는 유예 기간 동안 유료 혜택을 유지한다
  if (status === 'past_due') return now < until + graceMs

  return false
}

export const decideAccess = (request: AccessRequest, policy: AccessPolicy = DEFAULT_POLICY): AccessDecision => {
  const { subscription, isUnlocked, isAdAvailable, now } = request
  const today = dayOf(now)
  const usage = request.usage.day === today ? request.usage : { day: today, freeReports: 0, adsWatched: 0 }

  // 한 번 연 보고서는 다시 광고를 보지 않는다
  if (isUnlocked) return { kind: 'open', reason: 'already-unlocked' }
  if (isPaying(subscription, now, policy.graceMs)) return { kind: 'open', reason: 'paid' }
  if (usage.freeReports < policy.freeReportsPerDay) return { kind: 'open', reason: 'daily-free' }
  if (usage.adsWatched >= policy.maxAdsPerDay) return { kind: 'upgrade' }
  // 광고가 없는 건 사용자 잘못이 아니므로 답변을 막지 않는다
  if (!isAdAvailable) return { kind: 'open', reason: 'no-ad-available' }

  return { kind: 'ad', seconds: policy.adSeconds }
}

export const recordAccess = (usage: Usage, decision: AccessDecision, now: number): Usage => {
  const today = dayOf(now)
  const base = usage.day === today ? usage : { day: today, freeReports: 0, adsWatched: 0 }
  if (decision.kind === 'ad') return { ...base, adsWatched: base.adsWatched + 1 }
  if (decision.kind === 'open' && decision.reason === 'daily-free') return { ...base, freeReports: base.freeReports + 1 }

  return base
}
