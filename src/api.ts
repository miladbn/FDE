export interface QuizResult { score: number; total: number; at: string }

export interface Progress {
  startDate: string | null
  catchUp: boolean
  done: Record<number, boolean>
  watched: Record<string, boolean>
  notes: Record<number, string>
  links: Record<number, string>
  hours: Record<number, number>
  activity: Record<string, number>
  quizzes: Record<number, QuizResult>
}

export const emptyProgress = (): Progress => ({
  startDate: null, catchUp: false, done: {}, watched: {}, notes: {}, links: {}, hours: {}, activity: {}, quizzes: {},
})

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

export interface ShareInfo { token: string | null; includeNotes: boolean }
export interface SharedProgress { username: string; includeNotes: boolean; updatedAt?: number; progress: Progress }

export const api = {
  me: () => request<{ username: string }>('GET', '/api/me'),
  signup: (username: string, password: string) => request<{ username: string }>('POST', '/api/signup', { username, password }),
  login: (username: string, password: string) => request<{ username: string }>('POST', '/api/login', { username, password }),
  logout: () => request<{ ok: true }>('POST', '/api/logout', {}),

  getProgress: async () => ({ ...emptyProgress(), ...(await request<Partial<Progress>>('GET', '/api/progress')) }),
  saveProgress: (p: Progress, keepalive = false) => request<{ ok: true }>('PUT', '/api/progress', p, keepalive),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: true }>('POST', '/api/account/password', { currentPassword, newPassword }),
  deleteAccount: (password: string) => request<{ ok: true }>('POST', '/api/account/delete', { password }),
  exportProgress: () => request<Record<string, unknown>>('GET', '/api/account/export'),

  getShare: () => request<ShareInfo>('GET', '/api/share'),
  setShare: (includeNotes: boolean, rotate = false) => request<ShareInfo>('POST', '/api/share', { includeNotes, rotate }),
  stopShare: () => request<{ ok: true }>('DELETE', '/api/share'),
  getShared: async (token: string) => {
    const s = await request<SharedProgress>('GET', `/api/shared/${encodeURIComponent(token)}`)
    return { ...s, progress: { ...emptyProgress(), ...s.progress } }
  },

  tutorStatus: () => request<{ configured: boolean; used: number; limit: number }>('GET', '/api/tutor/status'),
}

export type TutorMode = 'explain' | 'quiz' | 'review' | 'chat'
export interface ChatMessage { role: 'user' | 'assistant'; content: string }

/** Stream a tutor answer. Calls onText for each chunk; resolves when the answer is complete. */
export async function streamTutor(
  args: { day: number; mode: TutorMode; messages: ChatMessage[] },
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<{ notice?: string }> {
  const res = await fetch('/api/tutor', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal,
  })
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(res.status, data.error ?? `Tutor request failed (${res.status})`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let notice: string | undefined
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    let sep: number
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      const line = chunk.split('\n').find((l) => l.startsWith('data: '))
      if (!line) continue
      const event = JSON.parse(line.slice(6)) as { type: string; text?: string; message?: string }
      if (event.type === 'text' && event.text) onText(event.text)
      else if (event.type === 'notice') notice = event.message
      else if (event.type === 'error') throw new ApiError(502, event.message ?? 'Tutor error')
    }
  }
  return { notice }
}

/** Progress saved by the earlier, browser-only version of this app (if any). */
export function readLegacyProgress(): Partial<Progress> | null {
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
