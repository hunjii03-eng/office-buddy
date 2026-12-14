import { readToken } from './token.mjs'

const URL = 'http://127.0.0.1:4591/event'
const WAIT_MS = 800

// 표시용 훅이라 어떤 실패도 Codex 작업을 방해하면 안 되므로 항상 조용히 끝나고 아무것도 출력하지 않는다
try {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const event = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  // 도구 결과는 화면에 쓰지 않고 클 수 있어서 보내지 않는다
  delete event.tool_response

  const token = readToken()
  if (token) {
    await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Office-Token': token },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(WAIT_MS),
    })
  }
} catch {}

process.exit(0)
