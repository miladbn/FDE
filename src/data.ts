import plan from './data/plan.json'

export type TaskType = 'Learn' | 'Build' | 'Practice' | 'Career' | 'Review'

export interface Video {
  id: string
  title: string
  channel: string | null
}

export interface Day {
  day: number
  week: number
  task: string
  hours: number
  type: TaskType
  resource: string | null
  deliverable: string | null
  videos: Video[]
  search: string
}

export interface Week {
  week: number
  month: number
  title: string
}

export const DEFAULT_START = plan.startDate
export const WEEKS = plan.weeks as Week[]
export const DAYS = plan.days as Day[]
export const TOTAL_HOURS = DAYS.reduce((s, d) => s + d.hours, 0)

export const MONTHS: Record<number, { name: string; goal: string }> = {
  1: { name: 'Month 1 · Backend foundations', goal: 'Build, test and deploy a real data-sync service (Project 1).' },
  2: { name: 'Month 2 · AI engineering', goal: 'LLM APIs, RAG, evals, MCP and agents — ship Projects 2 & 3.' },
  3: { name: 'Month 3 · Portfolio & job search', goal: 'Case studies, customer skills, applications and interview practice.' },
}

/** What you should be able to do by the end of each week. */
export const WEEK_GOALS: Record<number, string> = {
  1: 'Build a typed Fastify API with validation, JWT auth, tests, and a third-party API integration.',
  2: 'Write real SQL, design a schema, use an ORM with migrations, and make slow queries fast.',
  3: 'Containerize your stack, handle OAuth, webhooks and background jobs — and start Project 1.',
  4: 'Deploy to the cloud with CI/CD, pick up Python + pandas, and publish Project 1.',
  5: 'Call Claude from TypeScript: prompting, structured output, tool use and streaming chat.',
  6: 'Build a RAG app on pgvector with hybrid search, citations and reranking.',
  7: 'Measure AI quality with evals while building the KYC assistant (Project 2).',
  8: 'Understand MCP, write your own MCP server and build an agent over company data (Project 3).',
  9: 'Harden, polish and present your three projects as case studies and demos.',
  10: 'Learn customer discovery, rewrite your CV and LinkedIn, and build a target company list.',
  11: 'Apply every other day while practising scoping, integration design and timed coding.',
  12: 'Behavioural stories, take-homes, debugging drills and mock interviews.',
  13: 'Final mock loop, relocation research, and your 90-day retrospective.',
}

export const TYPE_COLORS: Record<TaskType, string> = {
  Learn: 'var(--learn)',
  Build: 'var(--build)',
  Practice: 'var(--practice)',
  Career: 'var(--career)',
  Review: 'var(--review)',
}

export function addDays(iso: string, n: number): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d + n)
}

export function dayIndexForToday(startIso: string): number {
  const start = addDays(startIso, 0)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today.getTime() - start.getTime()) / 86_400_000) + 1
}

export const fmtDate = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const ytWatch = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
export const ytSearch = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
