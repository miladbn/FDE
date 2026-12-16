import Anthropic from '@anthropic-ai/sdk'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance } from 'fastify'
import { q } from './db.ts'

const here = dirname(fileURLToPath(import.meta.url))
const plan = JSON.parse(readFileSync(join(here, '..', 'src', 'data', 'plan.json'), 'utf8')) as {
  weeks: { week: number; title: string }[]
  days: { day: number; week: number; task: string; type: string; resource: string | null; deliverable: string | null }[]
}

export const TUTOR_DAILY_LIMIT = Number(process.env.TUTOR_DAILY_LIMIT ?? 50)
const MODEL = 'claude-opus-5-5'

type Mode = 'explain' | 'quiz' | 'review' | 'chat'
interface TutorBody {
  day?: unknown
  mode?: unknown
  messages?: unknown
}

const SYSTEM = `You are a patient, practical tutor inside a 90-day study plan for someone switching into a Forward Deployed Engineer (FDE) / AI engineering role. They are an experienced front-end (React) developer learning backend, databases, cloud, LLM APIs, RAG, evals, MCP and customer-facing skills.

How to tutor:
- Teach for the specific day's task you are given. Connect it to why an FDE needs it with a real customer example (fintech examples fit well).
- Be concrete: short explanations, small TypeScript/SQL/Python snippets when they help, and a clear next step.
- Keep answers focused, around 150-400 words unless the learner asks for more. Use Markdown headings sparingly, bullet lists and fenced code blocks.
- When you quiz, ask ONE question at a time, wait for the answer, then give feedback and the next question.
- When you review work, be honest and specific: what is good, what is missing against the deliverable, and the top 3 improvements in priority order.
- If you are unsure about a fast-changing detail (library versions, APIs), say so and point to the official docs.`

const MODE_PROMPT: Record<Exclude<Mode, 'chat'>, string> = {
  explain: 'Explain the core concepts I need for today, in the order I should learn them, then give me a short step-by-step plan for today\'s session.',
  quiz: 'Quiz me on today\'s topic. Ask one question at a time and wait for my answer before continuing. Start with an easy question.',
  review: 'Review my work for today against the deliverable. Here is what I built:',
}

function dayContext(dayNum: number) {
  const d = plan.days.find((x) => x.day === dayNum)
  if (!d) return null
  const w = plan.weeks.find((x) => x.week === d.week)
  return [
    `Day ${d.day} of 90 · Week ${d.week}: ${w?.title ?? ''}`,
    `Type: ${d.type}`,
    `Task: ${d.task}`,
    d.resource ? `Suggested reading: ${d.resource}` : null,
    d.deliverable ? `Deliverable: ${d.deliverable}` : null,
  ].filter(Boolean).join('\n')
}

/** Validate the chat history the browser sends; returns null if it is malformed. */
function readMessages(raw: unknown): Anthropic.MessageParam[] | null {
  if (!Array.isArray(raw) || raw.length > 40) return null
  let total = 0
  const out: Anthropic.MessageParam[] = []
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null
    const { role, content } = m as { role?: unknown; content?: unknown }
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || !content.trim()) return null
    total += content.length
    out.push({ role, content: content.slice(0, 30_000) })
  }
  if (total > 120_000) return null
  return out
}

let client: Anthropic | null = null
function getClient() {
  // Reads ANTHROPIC_API_KEY (or an `ant auth login` profile) from the environment.
  client ??= new Anthropic()
  return client
}

export function tutorConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || process.env.TUTOR_ENABLED === '1')
}

export function registerTutor(app: FastifyInstance, requireUserId: (req: any, reply: any) => number | null) {
  app.get('/api/tutor/status', async (req, reply) => {
    const userId = requireUserId(req, reply)
    if (userId == null) return reply
    const today = new Date().toISOString().slice(0, 10)
    const used = (q.tutorCount.get(userId, today) as { count: number } | undefined)?.count ?? 0
    return { configured: tutorConfigured(), used, limit: TUTOR_DAILY_LIMIT }
  })

  app.post('/api/tutor', async (req, reply) => {
    const userId = requireUserId(req, reply)
    if (userId == null) return reply
    if (!tutorConfigured()) {
      return reply.code(503).send({ error: 'The AI tutor is not set up on this server. Set ANTHROPIC_API_KEY and restart.' })
    }

    const body = (req.body ?? {}) as TutorBody
    const dayNum = Number(body.day)
    const mode = body.mode as Mode
    const ctx = Number.isInteger(dayNum) ? dayContext(dayNum) : null
    if (!ctx) return reply.code(400).send({ error: 'Unknown day' })
    if (!['explain', 'quiz', 'review', 'chat'].includes(mode)) return reply.code(400).send({ error: 'Unknown mode' })
    const history = readMessages(body.messages ?? [])
    if (!history) return reply.code(400).send({ error: 'Conversation is too long or malformed. Start a new one.' })

    const today = new Date().toISOString().slice(0, 10)
    const used = (q.tutorCount.get(userId, today) as { count: number } | undefined)?.count ?? 0
    if (used >= TUTOR_DAILY_LIMIT) {
      return reply.code(429).send({ error: `You've used today's ${TUTOR_DAILY_LIMIT} tutor messages. They reset at midnight UTC.` })
    }

    // The first user turn carries the day's context and the chosen action.
    const messages: Anthropic.MessageParam[] = history.map((m, i) => {
      if (i !== 0 || m.role !== 'user') return m
      const intro = mode === 'chat' ? '' : `${MODE_PROMPT[mode]}\n\n`
      return { role: 'user', content: `<today>\n${ctx}\n</today>\n\n${intro}${m.content}` }
    })
    if (messages.length === 0) {
      if (mode === 'chat' || mode === 'review') return reply.code(400).send({ error: 'Write a message first' })
      messages.push({ role: 'user', content: `<today>\n${ctx}\n</today>\n\n${MODE_PROMPT[mode]}` })
    }
    if (messages[messages.length - 1].role !== 'user') return reply.code(400).send({ error: 'Last message must be yours' })

    q.tutorBump.run(userId, today)

    // Stream the answer to the browser as Server-Sent Events.
    reply.hijack()
    const res = reply.raw
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`)

    const abort = new AbortController()
    req.raw.on('close', () => abort.abort())

    try {
      const stream = getClient().beta.messages.stream(
        {
          model: MODEL,
          max_tokens: 16000,
          output_config: { effort: 'medium' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          cache_control: { type: 'ephemeral' },
          system: SYSTEM,
          messages,
        },
        { signal: abort.signal },
      )
      stream.on('text', (text) => send({ type: 'text', text }))
      const final = await stream.finalMessage()
      if (final.stop_reason === 'refusal') {
        send({ type: 'error', message: 'The tutor declined to answer this. Try rephrasing your question.' })
      } else if (final.stop_reason === 'max_tokens') {
        send({ type: 'notice', message: 'The answer was cut off because it was very long. Ask the tutor to continue.' })
      }
      send({ type: 'done' })
    } catch (err) {
      if (!abort.signal.aborted) {
        req.log.error({ err }, 'tutor request failed')
        let message = 'The tutor is unavailable right now. Try again in a minute.'
        if (err instanceof Anthropic.AuthenticationError) message = 'The server\'s Anthropic API key is invalid.'
        else if (err instanceof Anthropic.RateLimitError) message = 'The tutor is busy (rate limited). Try again in a minute.'
        else if (err instanceof Anthropic.BadRequestError) message = 'The tutor could not process this conversation. Start a new one.'
        send({ type: 'error', message })
      }
    } finally {
      res.end()
    }
  })
}
