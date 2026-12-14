import { readToken } from './token.mjs'

const URL = 'http://127.0.0.1:4590/event'
const WAIT_MS = 800

// Grok의 HTTP 훅은 https만 허용해서 명령 훅으로 받아 로컬 서버에 넘긴다.
// 표시용 훅이라 어떤 실패도 Grok 작업을 방해하면 안 되므로 항상 조용히 끝난다.
try {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const event = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  // 도구 결과는 화면에 쓰지 않고 클 수 있어서 보내지 않는다
  delete event.toolResult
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
