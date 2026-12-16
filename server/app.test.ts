import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from './app.ts'

let app: FastifyInstance

beforeAll(async () => { app = await buildApp({ serveStatic: false }) })
afterAll(async () => { await app.close() })

/** Sign up a user and return their session cookie. */
async function signup(username: string, password = 'password123') {
  const res = await app.inject({ method: 'POST', url: '/api/signup', payload: { username, password } })
  expect(res.statusCode).toBe(200)
  const cookie = res.cookies.find((c) => c.name === 'fde_session')
  expect(cookie?.httpOnly).toBe(true)
  return { fde_session: cookie!.value }
}

describe('health', () => {
  it('reports ok', async () => {
    const res = await app.inject({ url: '/api/health' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, db: 'ok' })
  })
})

describe('auth', () => {
  it('rejects bad usernames, short passwords and duplicates (case-insensitive)', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/signup', payload: { username: 'x', password: 'password123' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/signup', payload: { username: 'shorty', password: 'short' } })).statusCode).toBe(400)
    await signup('Dana')
    expect((await app.inject({ method: 'POST', url: '/api/signup', payload: { username: 'dana', password: 'password123' } })).statusCode).toBe(409)
  })

  it('logs in, rejects wrong passwords, and logs out', async () => {
    await signup('erin', 'correct-horse')
    expect((await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'erin', password: 'nope' } })).statusCode).toBe(401)
    const login = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'erin', password: 'correct-horse' } })
    expect(login.statusCode).toBe(200)
    const cookies = { fde_session: login.cookies.find((c) => c.name === 'fde_session')!.value }
    expect((await app.inject({ url: '/api/me', cookies })).json()).toEqual({ username: 'erin' })
    await app.inject({ method: 'POST', url: '/api/logout', cookies, payload: {} })
    expect((await app.inject({ url: '/api/me', cookies })).statusCode).toBe(401)
  })

  it('locks a username after 10 failed logins', async () => {
    await signup('frank')
    for (let i = 0; i < 10; i++) {
      await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'frank', password: 'wrong' } })
    }
    const res = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'frank', password: 'password123' } })
    expect(res.statusCode).toBe(429)
  })
})

describe('progress', () => {
  it('requires login', async () => {
    expect((await app.inject({ url: '/api/progress' })).statusCode).toBe(401)
    expect((await app.inject({ method: 'PUT', url: '/api/progress', payload: {} })).statusCode).toBe(401)
  })

  it('saves per user, strips junk, and keeps users separate', async () => {
    const alice = await signup('alice')
    const bob = await signup('bob')
    const put = await app.inject({
      method: 'PUT', url: '/api/progress', cookies: alice,
      payload: {
        startDate: '2026-12-12', catchUp: true,
        done: { 1: true, 999: true }, watched: { Lk_uVEVGxOA: true, 'bad id': true },
        notes: { 1: 'hi' }, links: { 1: 'https://github.com/x/y', 2: 'javascript:alert(1)' },
        hours: { 1: 2.5, 2: 99 }, activity: { '2026-12-16': 3, nope: 1 },
        quizzes: { 1: { score: 3, total: 4, at: '2026-12-16' }, 2: { score: 9, total: 4, at: '2026-12-16' } },
        evil: 'x',
      },
    })
    expect(put.statusCode).toBe(200)
    const a = (await app.inject({ url: '/api/progress', cookies: alice })).json()
    expect(a).toMatchObject({
      startDate: '2026-12-12', catchUp: true, done: { 1: true }, watched: { Lk_uVEVGxOA: true },
      notes: { 1: 'hi' }, links: { 1: 'https://github.com/x/y' }, hours: { 1: 2.5 },
      activity: { '2026-12-16': 3 }, quizzes: { 1: { score: 3, total: 4, at: '2026-12-16' } },
    })
    expect(a.evil).toBeUndefined()
    expect(a.links[2]).toBeUndefined()
    expect(a.quizzes[2]).toBeUndefined()
    const b = (await app.inject({ url: '/api/progress', cookies: bob })).json()
    expect(b.done).toEqual({})
  })
})

describe('account', () => {
  it('changes the password and signs out old sessions', async () => {
    const old = await signup('gina', 'first-pass1')
    const res = await app.inject({ method: 'POST', url: '/api/account/password', cookies: old, payload: { currentPassword: 'first-pass1', newPassword: 'second-pass2' } })
    expect(res.statusCode).toBe(200)
    const fresh = { fde_session: res.cookies.find((c) => c.name === 'fde_session')!.value }
    expect((await app.inject({ url: '/api/me', cookies: old })).statusCode).toBe(401)
    expect((await app.inject({ url: '/api/me', cookies: fresh })).statusCode).toBe(200)
    expect((await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'gina', password: 'second-pass2' } })).statusCode).toBe(200)
  })

  it('refuses a wrong current password', async () => {
    const c = await signup('hana')
    const res = await app.inject({ method: 'POST', url: '/api/account/password', cookies: c, payload: { currentPassword: 'wrong', newPassword: 'whatever123' } })
    expect(res.statusCode).toBe(403)
  })

  it('exports progress as a download', async () => {
    const c = await signup('ivan')
    await app.inject({ method: 'PUT', url: '/api/progress', cookies: c, payload: { done: { 3: true } } })
    const res = await app.inject({ url: '/api/account/export', cookies: c })
    expect(res.headers['content-disposition']).toContain('attachment')
    expect(res.json()).toMatchObject({ app: 'fde-90-day', username: 'ivan', progress: { done: { 3: true } } })
  })

  it('deletes the account and everything with it', async () => {
    const c = await signup('jade')
    expect((await app.inject({ method: 'POST', url: '/api/account/delete', cookies: c, payload: { password: 'bad' } })).statusCode).toBe(403)
    expect((await app.inject({ method: 'POST', url: '/api/account/delete', cookies: c, payload: { password: 'password123' } })).statusCode).toBe(200)
    expect((await app.inject({ url: '/api/me', cookies: c })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'jade', password: 'password123' } })).statusCode).toBe(401)
  })
})

describe('mentor share link', () => {
  it('shares read-only progress, hides notes unless allowed, and can be revoked', async () => {
    const c = await signup('kim')
    await app.inject({ method: 'PUT', url: '/api/progress', cookies: c, payload: { done: { 1: true }, notes: { 1: 'secret' } } })
    const { token } = (await app.inject({ method: 'POST', url: '/api/share', cookies: c, payload: { includeNotes: false } })).json()
    expect(token).toMatch(/^[\w-]{20,}$/)

    const shared = (await app.inject({ url: `/api/shared/${token}` })).json()
    expect(shared).toMatchObject({ username: 'kim', progress: { done: { 1: true }, notes: {} } })

    await app.inject({ method: 'POST', url: '/api/share', cookies: c, payload: { includeNotes: true } })
    expect((await app.inject({ url: `/api/shared/${token}` })).json().progress.notes).toEqual({ 1: 'secret' })

    const rotated = (await app.inject({ method: 'POST', url: '/api/share', cookies: c, payload: { includeNotes: true, rotate: true } })).json()
    expect(rotated.token).not.toBe(token)
    expect((await app.inject({ url: `/api/shared/${token}` })).statusCode).toBe(404)

    await app.inject({ method: 'DELETE', url: '/api/share', cookies: c })
    expect((await app.inject({ url: `/api/shared/${rotated.token}` })).statusCode).toBe(404)
  })
})

describe('AI tutor', () => {
  it('needs login and explains when no API key is configured', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/tutor', payload: { day: 1, mode: 'explain', messages: [] } })).statusCode).toBe(401)
    const c = await signup('lee')
    const status = (await app.inject({ url: '/api/tutor/status', cookies: c })).json()
    expect(status).toMatchObject({ configured: false, used: 0 })
    const res = await app.inject({ method: 'POST', url: '/api/tutor', cookies: c, payload: { day: 1, mode: 'explain', messages: [] } })
    expect(res.statusCode).toBe(503)
  })
})
