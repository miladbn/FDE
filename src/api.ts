export interface Progress {
  startDate: string | null
  done: Record<number, boolean>
  watched: Record<string, boolean>
  notes: Record<number, string>
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    keepalive,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`)
  return data as T
}

export const api = {
  me: () => request<{ username: string }>('GET', '/api/me'),
  signup: (username: string, password: string) => request<{ username: string }>('POST', '/api/signup', { username, password }),
  login: (username: string, password: string) => request<{ username: string }>('POST', '/api/login', { username, password }),
  logout: () => request<{ ok: true }>('POST', '/api/logout', {}),
  getProgress: () => request<Progress>('GET', '/api/progress'),
  saveProgress: (p: Progress, keepalive = false) => request<{ ok: true }>('PUT', '/api/progress', p, keepalive),
}

/** Progress saved by the earlier, browser-only version of this app (if any). */
export function readLegacyProgress(): Progress | null {
  try {
    const done = JSON.parse(localStorage.getItem('fde.done') ?? '{}')
    const watched = JSON.parse(localStorage.getItem('fde.watched') ?? '{}')
    const notes = JSON.parse(localStorage.getItem('fde.notes') ?? '{}')
    const start = localStorage.getItem('fde.start')
    const has = [done, watched, notes].some((o) => Object.values(o).some(Boolean))
    return has ? { startDate: start ? JSON.parse(start) : null, done, watched, notes } : null
  } catch {
    return null
  }
}

export function clearLegacyProgress() {
  ;['fde.done', 'fde.watched', 'fde.notes', 'fde.start'].forEach((k) => localStorage.removeItem(k))
}
