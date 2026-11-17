import type { Choice, Outfit, Situation } from '../types'

const RETRY: Choice = { id: 'retry', label: '다시 시도하기' }
const DIFFERENT: Choice = { id: 'different', label: '다른 방법으로 해보기' }
const DISMISS: Choice = { id: 'dismiss', label: '그만두기' }

export const NO_SITUATION: Situation = { kind: 'none', title: '', detail: '', choices: [] }

export const OFFLINE: Situation = {
  kind: 'offline',
  title: '인터넷이 끊겼어요',
  detail: '우주선을 타고 신호를 찾으러 가요',
  choices: [],
}

export const WENT_HOME: Situation = {
  kind: 'home',
  title: '토큰이 떨어져서 퇴근했어요',
  detail: '전화하면 다시 부를 수 있어요',
  choices: [{ id: 'call', label: 'A에게 전화하기' }],
}

export const ON_THE_PHONE: Situation = {
  kind: 'phone',
  title: '여보세요, A예요',
  detail: '토큰을 충전하면 바로 출근할게요',
  choices: [
    { id: 'topup', label: '토큰 충전하기' },
    { id: 'retry', label: '충전했어요, 다시 와 주세요' },
    { id: 'hangup', label: '한도가 풀릴 때까지 기다리기' },
  ],
}

const problem = (title: string, detail: string, choices: Choice[]): Situation => ({ kind: 'problem', title, detail, choices })

export const situationForError = (error: string, details = ''): Situation => {
  switch (error) {
    case 'rate_limit':
    case 'billing_error':
      return WENT_HOME
    case 'overloaded':
    case 'server_error':
      return problem('서버가 잠시 바빠요', details || '잠시 뒤에 다시 하면 대개 풀려요', [RETRY, DISMISS])
    case 'authentication_failed':
    case 'oauth_org_not_allowed':
    case 'cloud_credential_error':
      return problem('로그인을 확인해야 해요', details || '계정을 다시 연결한 뒤 시도해 주세요', [RETRY, DISMISS])
    case 'max_output_tokens':
      return problem('답변이 너무 길어서 끊겼어요', details || '이어서 쓰거나 짧게 나눠서 할 수 있어요', [
        { id: 'continue', label: '이어서 쓰기' },
        DIFFERENT,
        DISMISS,
      ])
    case 'invalid_request':
      return problem('요청을 처리하지 못했어요', details || '대화가 너무 길거나 첨부가 맞지 않을 수 있어요', [DIFFERENT, DISMISS])
    case 'model_not_found':
      return problem('이 모델을 쓸 수 없어요', details || '다른 모델로 바꾼 뒤 시도해 주세요', [RETRY, DISMISS])
    default:
      return problem('문제가 생겨서 멈췄어요', details || '원인을 확인하지 못했어요', [RETRY, DIFFERENT, DISMISS])
  }
}

export const situationForRefusal = (explanation: string | null): Situation =>
  problem('이 요청은 진행하지 못했어요', explanation ?? '요청을 조금 바꾸면 도와드릴 수 있을지도 몰라요', [DIFFERENT, DISMISS])

export const outfitFor = (model: string): Outfit => {
  const name = model.toLowerCase()
  if (name.includes('opus')) return 'suit'
  if (name.includes('sonnet')) return 'casual'

  return 'plain'
}

export const letterOf = (index: number) => String.fromCharCode(65 + index)
