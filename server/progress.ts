/** Everything a user's progress can contain. The server keeps only well-formed fields. */
export interface QuizResult { score: number; total: number; at: string }

export interface Progress {
  startDate: string | null
  catchUp: boolean
  done: Record<string, true>
  watched: Record<string, true>
  notes: Record<string, string>
  links: Record<string, string>
  hours: Record<string, number>
  activity: Record<string, number>
  quizzes: Record<string, QuizResult>
}

export const emptyProgress = (): Progress => ({
  startDate: null, catchUp: false, done: {}, watched: {}, notes: {}, links: {}, hours: {}, activity: {}, quizzes: {},
})

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isDay = (k: string) => /^\d{1,3}$/.test(k) && +k >= 1 && +k <= 90
const isWeek = (k: string) => /^\d{1,2}$/.test(k) && +k >= 1 && +k <= 13
const entries = (o: unknown) => (o && typeof o === 'object' ? Object.entries(o as Record<string, unknown>) : [])

function isHttpUrl(v: string) {
  try {
    const u = new URL(v)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function sanitizeProgress(input: unknown): Progress {
  const out = emptyProgress()
  if (!input || typeof input !== 'object') return out
  const p = input as Record<string, unknown>

  if (typeof p.startDate === 'string' && DATE_RE.test(p.startDate)) out.startDate = p.startDate
  out.catchUp = p.catchUp === true

  for (const [k, v] of entries(p.done)) if (isDay(k) && v === true) out.done[k] = true
  for (const [k, v] of entries(p.watched)) if (/^[\w-]{11}$/.test(k) && v === true) out.watched[k] = true
  for (const [k, v] of entries(p.notes)) if (isDay(k) && typeof v === 'string' && v.trim()) out.notes[k] = v.slice(0, 10_000)
  for (const [k, v] of entries(p.links)) {
    if (isDay(k) && typeof v === 'string' && v.length <= 500 && isHttpUrl(v.trim())) out.links[k] = v.trim()
  }
  for (const [k, v] of entries(p.hours)) {
    if (isDay(k) && typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 24) out.hours[k] = Math.round(v * 4) / 4
  }
  // Keep at most the latest 800 days of activity.
  const acts = entries(p.activity)
    .filter(([k, v]) => DATE_RE.test(k) && typeof v === 'number' && v > 0)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, 800)
  for (const [k, v] of acts) out.activity[k] = Math.min(1000, Math.floor(v as number))
  for (const [k, v] of entries(p.quizzes)) {
    const q = v as Partial<QuizResult> | null
    if (
      isWeek(k) && q && Number.isInteger(q.score) && Number.isInteger(q.total) &&
      q.total! > 0 && q.total! <= 50 && q.score! >= 0 && q.score! <= q.total! &&
      typeof q.at === 'string' && DATE_RE.test(q.at)
    ) {
      out.quizzes[k] = { score: q.score!, total: q.total!, at: q.at }
    }
  }
  return out
}
