import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { q, type UserRow } from './db.ts'
import {
  DUMMY_HASH, MAX_PASSWORD, MIN_PASSWORD, USERNAME_RE,
  clearFailures, hashPassword, hashToken, isLockedOut, newSessionToken, recordFailure, verifyPassword,
} from './auth.ts'

const PORT = Number(process.env.PORT ?? 3001)
const SESSION_COOKIE = 'fde_session'
const SESSION_DAYS = 30
const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')

const app = Fastify({ logger: { level: 'info' }, bodyLimit: 512 * 1024 })
await app.register(cookie)

// ---------- helpers ----------

interface SessionUser { id: number; username: string }

function currentUser(req: FastifyRequest): SessionUser | null {
  const token = req.cookies[SESSION_COOKIE]
  if (!token) return null
  return (q.sessionUser.get(hashToken(token), Date.now()) as SessionUser | undefined) ?? null
}

function startSession(reply: FastifyReply, userId: number) {
  const token = newSessionToken()
  const expires = Date.now() + SESSION_DAYS * 86_400_000
  q.insertSession.run(hashToken(token), userId, expires)
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/', httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: SESSION_DAYS * 86_400,
  })
}

function requireUser(req: FastifyRequest, reply: FastifyReply): SessionUser | null {
  const user = currentUser(req)
  if (!user) reply.code(401).send({ error: 'Not logged in' })
  return user
}

interface Credentials { username?: unknown; password?: unknown }

function readCredentials(body: Credentials | undefined) {
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  return { username, password }
}

/** Keep only well-formed progress fields, so the stored JSON stays clean and small. */
function sanitizeProgress(input: any) {
  const out = { startDate: null as string | null, done: {} as Record<string, true>, watched: {} as Record<string, true>, notes: {} as Record<string, string> }
  if (!input || typeof input !== 'object') return out
  if (typeof input.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) out.startDate = input.startDate
  const isDay = (k: string) => /^\d{1,3}$/.test(k) && +k >= 1 && +k <= 90
  for (const [k, v] of Object.entries(input.done ?? {})) if (isDay(k) && v === true) out.done[k] = true
  for (const [k, v] of Object.entries(input.watched ?? {})) if (/^[\w-]{11}$/.test(k) && v === true) out.watched[k] = true
  for (const [k, v] of Object.entries(input.notes ?? {})) if (isDay(k) && typeof v === 'string' && v.trim()) out.notes[k] = v.slice(0, 10_000)
  return out
}

// ---------- auth routes ----------

app.post('/api/signup', async (req, reply) => {
  const { username, password } = readCredentials(req.body as Credentials)
  if (!USERNAME_RE.test(username)) {
    return reply.code(400).send({ error: 'Username must be 3–32 characters: letters, numbers, . _ -' })
  }
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return reply.code(400).send({ error: `Password must be at least ${MIN_PASSWORD} characters` })
  }
  if (q.userByName.get(username)) return reply.code(409).send({ error: 'That username is taken' })

  const hash = await hashPassword(password)
  try {
    const { lastInsertRowid } = q.insertUser.run(username, hash, Date.now())
    startSession(reply, Number(lastInsertRowid))
  } catch {
    return reply.code(409).send({ error: 'That username is taken' })
  }
  return { username }
})

app.post('/api/login', async (req, reply) => {
  const { username, password } = readCredentials(req.body as Credentials)
  const limitKey = `${username.toLowerCase()}|${req.ip}`
  if (isLockedOut(limitKey)) {
    return reply.code(429).send({ error: 'Too many failed attempts. Try again in 15 minutes.' })
  }
  const user = q.userByName.get(username) as UserRow | undefined
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH)
  if (!user || !ok) {
    recordFailure(limitKey)
    return reply.code(401).send({ error: 'Wrong username or password' })
  }
  clearFailures(limitKey)
  startSession(reply, user.id)
  return { username: user.username }
})

app.post('/api/logout', async (req, reply) => {
  const token = req.cookies[SESSION_COOKIE]
  if (token) q.deleteSession.run(hashToken(token))
  reply.clearCookie(SESSION_COOKIE, { path: '/' })
  return { ok: true }
})

app.get('/api/me', async (req, reply) => {
  const user = requireUser(req, reply)
  if (!user) return reply
  return { username: user.username }
})

// ---------- progress routes ----------

app.get('/api/progress', async (req, reply) => {
  const user = requireUser(req, reply)
  if (!user) return reply
  const row = q.getProgress.get(user.id) as { data: string; updated_at: number } | undefined
  return row ? { ...JSON.parse(row.data), updatedAt: row.updated_at } : sanitizeProgress(null)
})

app.put('/api/progress', async (req, reply) => {
  const user = requireUser(req, reply)
  if (!user) return reply
  const clean = sanitizeProgress(req.body)
  const now = Date.now()
  q.upsertProgress.run(user.id, JSON.stringify(clean), now)
  return { ok: true, updatedAt: now }
})

// ---------- serve the built React app (production) ----------

if (existsSync(DIST)) {
  await app.register(fastifyStatic, { root: DIST })
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html')
    reply.code(404).send({ error: 'Not found' })
  })
}

// Clean up expired sessions once an hour.
setInterval(() => q.deleteExpired.run(Date.now()), 3_600_000).unref()

await app.listen({ port: PORT, host: '127.0.0.1' })
