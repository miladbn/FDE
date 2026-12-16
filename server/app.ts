import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import * as Sentry from '@sentry/node'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { q, type UserRow } from './db.ts'
import {
  DUMMY_HASH, MAX_PASSWORD, MIN_PASSWORD, USERNAME_RE,
  clearFailures, hashPassword, hashToken, isLockedOut, newSessionToken, recordFailure, verifyPassword,
} from './auth.ts'
import { emptyProgress, sanitizeProgress, type Progress } from './progress.ts'
import { registerTutor } from './tutor.ts'

const SESSION_COOKIE = 'fde_session'
const SESSION_DAYS = 30
const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')

interface SessionUser { id: number; username: string }
interface Credentials { username?: unknown; password?: unknown }

export async function buildApp(opts: { logger?: boolean; serveStatic?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 512 * 1024, trustProxy: true })
  await app.register(cookie)
  if (process.env.SENTRY_DSN) Sentry.setupFastifyErrorHandler(app)

  // ---------- helpers ----------

  function currentUser(req: FastifyRequest): SessionUser | null {
    const token = req.cookies[SESSION_COOKIE]
    if (!token) return null
    return (q.sessionUser.get(hashToken(token), Date.now()) as SessionUser | undefined) ?? null
  }

  function startSession(reply: FastifyReply, userId: number) {
    const token = newSessionToken()
    q.insertSession.run(hashToken(token), userId, Date.now() + SESSION_DAYS * 86_400_000)
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: SESSION_DAYS * 86_400,
    })
  }

  function requireUser(req: FastifyRequest, reply: FastifyReply): SessionUser | null {
    const user = currentUser(req)
    if (!user) reply.code(401).send({ error: 'Not logged in' })
    return user
  }

  const readCredentials = (body: Credentials | undefined) => ({
    username: typeof body?.username === 'string' ? body.username.trim() : '',
    password: typeof body?.password === 'string' ? body.password : '',
  })

  function loadProgress(userId: number): Progress & { updatedAt?: number } {
    const row = q.getProgress.get(userId) as { data: string; updated_at: number } | undefined
    return row ? { ...sanitizeProgress(JSON.parse(row.data)), updatedAt: row.updated_at } : emptyProgress()
  }

  async function checkPassword(userId: number, password: unknown) {
    const user = q.userById.get(userId) as UserRow | undefined
    return Boolean(user && typeof password === 'string' && (await verifyPassword(password, user.password_hash)))
  }

  // ---------- health ----------

  app.get('/api/health', async (_req, reply) => {
    try {
      q.ping.get()
      return { ok: true, db: 'ok', time: new Date().toISOString() }
    } catch {
      return reply.code(503).send({ ok: false, db: 'error' })
    }
  })

  // ---------- auth ----------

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

  // ---------- account settings ----------

  app.post('/api/account/password', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const { currentPassword, newPassword } = (req.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown }
    if (!(await checkPassword(user.id, currentPassword))) return reply.code(403).send({ error: 'Current password is wrong' })
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD || newPassword.length > MAX_PASSWORD) {
      return reply.code(400).send({ error: `New password must be at least ${MIN_PASSWORD} characters` })
    }
    q.updatePassword.run(await hashPassword(newPassword), user.id)
    // Sign out every other device, keep this one signed in with a fresh session.
    q.deleteUserSessions.run(user.id)
    startSession(reply, user.id)
    return { ok: true }
  })

  app.post('/api/account/delete', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const { password } = (req.body ?? {}) as { password?: unknown }
    if (!(await checkPassword(user.id, password))) return reply.code(403).send({ error: 'Password is wrong' })
    q.deleteUser.run(user.id) // sessions, progress, share link and tutor usage are deleted with it
    reply.clearCookie(SESSION_COOKIE, { path: '/' })
    return { ok: true }
  })

  app.get('/api/account/export', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const { updatedAt: _ignored, ...progress } = loadProgress(user.id)
    reply.header('Content-Disposition', `attachment; filename="fde-progress-${user.username}.json"`)
    return { app: 'fde-90-day', version: 1, username: user.username, exportedAt: new Date().toISOString(), progress }
  })

  // ---------- progress ----------

  app.get('/api/progress', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    return loadProgress(user.id)
  })

  app.put('/api/progress', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const clean = sanitizeProgress(req.body)
    const now = Date.now()
    q.upsertProgress.run(user.id, JSON.stringify(clean), now)
    return { ok: true, updatedAt: now }
  })

  // ---------- share with a mentor (read-only link) ----------

  app.get('/api/share', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const row = q.getShare.get(user.id) as { token: string; include_notes: number } | undefined
    return row ? { token: row.token, includeNotes: !!row.include_notes } : { token: null, includeNotes: false }
  })

  app.post('/api/share', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    const { includeNotes, rotate } = (req.body ?? {}) as { includeNotes?: unknown; rotate?: unknown }
    const existing = q.getShare.get(user.id) as { token: string } | undefined
    if (existing && rotate !== true) {
      q.setShareNotes.run(includeNotes === true ? 1 : 0, user.id)
      return { token: existing.token, includeNotes: includeNotes === true }
    }
    const token = randomBytes(18).toString('base64url')
    q.upsertShare.run(user.id, token, includeNotes === true ? 1 : 0, Date.now())
    return { token, includeNotes: includeNotes === true }
  })

  app.delete('/api/share', async (req, reply) => {
    const user = requireUser(req, reply)
    if (!user) return reply
    q.deleteShare.run(user.id)
    return { ok: true }
  })

  app.get<{ Params: { token: string } }>('/api/shared/:token', async (req, reply) => {
    const token = req.params.token
    if (!/^[\w-]{10,64}$/.test(token)) return reply.code(404).send({ error: 'This link is not valid' })
    const row = q.shareByToken.get(token) as { user_id: number; include_notes: number; username: string } | undefined
    if (!row) return reply.code(404).send({ error: 'This link is not valid or was turned off' })
    const { updatedAt, ...progress } = loadProgress(row.user_id)
    if (!row.include_notes) progress.notes = {}
    return { username: row.username, includeNotes: !!row.include_notes, updatedAt, progress }
  })

  // ---------- AI tutor ----------

  registerTutor(app, (req, reply) => requireUser(req, reply)?.id ?? null)

  // ---------- the built React app ----------

  if ((opts.serveStatic ?? true) && existsSync(DIST)) {
    await app.register(fastifyStatic, {
      root: DIST,
      setHeaders(res, path) {
        // Hashed assets can be cached forever; the service worker and page must stay fresh.
        if (path.includes(`${join('dist', 'assets')}`)) res.header('Cache-Control', 'public, max-age=31536000, immutable')
        else res.header('Cache-Control', 'no-cache')
      },
    })
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.header('Cache-Control', 'no-cache').sendFile('index.html')
      reply.code(404).send({ error: 'Not found' })
    })
  }

  return app
}

export function startCleanup() {
  // Remove expired sessions once an hour.
  setInterval(() => q.deleteExpired.run(Date.now()), 3_600_000).unref()
}
