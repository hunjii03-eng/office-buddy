import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const folder = () => join(homedir(), '.office-buddy-codex')
const file = () => join(folder(), 'token')

export const readToken = () => {
  try {
    return readFileSync(file(), 'utf8').trim()
  } catch {
    return ''
  }
}

export const ensureToken = () => {
  const existing = readToken()
  if (existing) return existing

  const token = randomBytes(32).toString('hex')
  mkdirSync(folder(), { recursive: true })
  writeFileSync(file(), token, { mode: 0o600 })

  return token
}

export const isSameToken = (given, token) => {
  const a = Buffer.from(String(given ?? ''))
  const b = Buffer.from(token)

  return a.length === b.length && timingSafeEqual(a, b)
}
