import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const KEY_LEN = 64

/** Hash a password as `scrypt$<salt hex>$<hash hex>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scryptAsync(password, salt, KEY_LEN)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split('$')
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}

/** A stored hash for a password nobody knows, so unknown usernames take as long as wrong passwords. */
export const DUMMY_HASH = await hashPassword(randomBytes(16).toString('hex'))

export const newSessionToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/
export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 200

/** Simple in-memory limit on failed logins: 10 failures per username+IP per 15 minutes. */
const failures = new Map<string, { count: number; until: number }>()
const WINDOW_MS = 15 * 60 * 1000

export function isLockedOut(key: string): boolean {
  const f = failures.get(key)
  if (!f) return false
  if (Date.now() > f.until) { failures.delete(key); return false }
  return f.count >= 10
}

export function recordFailure(key: string) {
  const f = failures.get(key)
  if (!f || Date.now() > f.until) failures.set(key, { count: 1, until: Date.now() + WINDOW_MS })
  else f.count++
}

export const clearFailures = (key: string) => failures.delete(key)
