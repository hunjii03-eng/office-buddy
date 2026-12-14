import { closeSync, fstatSync, openSync, readSync } from 'node:fs'
import { basename } from 'node:path'

const MAX_READ = 4 * 1024 * 1024
const NEWLINE = 10

const sizeOf = path => {
  const fd = openSync(path, 'r')
  try {
    return fstatSync(fd).size
  } finally {
    closeSync(fd)
  }
}

const kindOf = info => (typeof info === 'string' ? info : info && typeof info === 'object' ? Object.keys(info)[0] : 'other')

const errorEvent = (turn_id, error) => ({ hook_event_name: 'OfficeTaskError', turn_id, kind: kindOf(error.codex_error_info) })

// 뒤에서 계속 도는 명령은 결과가 남아도 끝난 것이 아니다
const STILL_RUNNING = /Process running with session ID/

const toolEndEvent = payload => {
  if (payload.type !== 'function_call_output' && payload.type !== 'custom_tool_call_output') return null
  if (typeof payload.call_id !== 'string' || STILL_RUNNING.test(JSON.stringify(payload.output ?? ''))) return null

  return { hook_event_name: 'OfficeToolEnded', tool_use_id: payload.call_id, turn_id: payload.internal_chat_message_metadata_passthrough?.turn_id }
}

// 훅으로 오지 않는 것(웹 검색, 중간 설명, 거절된 도구, 실패)만 골라서 훅과 같은 모양으로 바꾼다.
// 모델의 내부 추론(reasoning)은 쓰지 않고, 사용자에게 쓴 설명만 쓴다
export const eventOfLine = line => {
  let record
  try {
    record = JSON.parse(line)
  } catch {
    return null
  }
  const payload = record?.payload
  if (!payload || typeof payload !== 'object') return null
  if (record.type === 'response_item') return toolEndEvent(payload)
  if (record.type !== 'event_msg') return null
  const turn_id = payload.turn_id

  if (payload.type === 'item_completed') {
    const item = payload.item ?? {}
    if (item.type === 'WebSearch') {
      const url = String(item.action?.url ?? '')
      return { hook_event_name: 'OfficeWebSearch', turn_id, query: url ? '' : String(item.query ?? ''), url }
    }
    if (item.type === 'AgentMessage' && item.phase === 'commentary') {
      const text = (Array.isArray(item.content) ? item.content : []).map(part => part?.text ?? '').join(' ')
      return { hook_event_name: 'OfficeNarration', turn_id, text }
    }
    return null
  }
  if (payload.type === 'task_complete' && payload.error) return errorEvent(turn_id, payload.error)
  if (payload.type === 'turn_aborted') {
    return payload.error ? errorEvent(turn_id, payload.error) : { hook_event_name: 'OfficeAborted', turn_id }
  }

  return null
}

export const isTranscript = path => typeof path === 'string' && /^rollout-.+\.jsonl$/.test(basename(path.replaceAll('\\', '/')))

// Codex 기록 파일의 형식은 바뀔 수 있어서, 읽지 못하면 훅만으로 계속 보여 준다
export const followTranscript = path => {
  let offset = 0
  let rest = Buffer.alloc(0)
  try {
    offset = sizeOf(path)
  } catch {}

  return () => {
    const events = []
    try {
      const fd = openSync(path, 'r')
      try {
        const size = fstatSync(fd).size
        if (size < offset) {
          offset = size
          rest = Buffer.alloc(0)
        }
        const chunk = Buffer.alloc(Math.min(size - offset, MAX_READ))
        const count = readSync(fd, chunk, 0, chunk.length, offset)
        offset += count
        rest = Buffer.concat([rest, chunk.subarray(0, count)])
      } finally {
        closeSync(fd)
      }
      const end = rest.lastIndexOf(NEWLINE)
      if (end === -1) return events
      const lines = rest.subarray(0, end).toString('utf8').split('\n')
      rest = Buffer.from(rest.subarray(end + 1))
      for (const line of lines) {
        const event = eventOfLine(line)
        if (event) events.push(event)
      }
    } catch {}

    return events
  }
}
