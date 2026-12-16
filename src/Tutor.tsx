import { useEffect, useRef, useState } from 'react'
import { ApiError, api, streamTutor, type ChatMessage, type TutorMode } from './api'
import type { Day } from './data'
import { Markdown } from './ui'

interface Props {
  day: Day
  link?: string
  onClose: () => void
  onSessionExpired: () => void
}

const STARTERS: { mode: Exclude<TutorMode, 'chat' | 'review'>; label: string; text: string }[] = [
  { mode: 'explain', label: '📖 Explain today\'s topic', text: 'Explain today\'s topic.' },
  { mode: 'quiz', label: '❓ Quiz me', text: 'Quiz me.' },
]

export default function Tutor({ day, link, onClose, onSessionExpired }: Props) {
  const [status, setStatus] = useState<{ configured: boolean; used: number; limit: number } | null>(null)
  const [mode, setMode] = useState<TutorMode | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [reviewDraft, setReviewDraft] = useState(link ? `My work: ${link}\n\n` : '')
  const [showReview, setShowReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const abort = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.tutorStatus().then(setStatus).catch((e) => {
      if (e instanceof ApiError && e.status === 401) onSessionExpired()
      else setError('Could not reach the tutor.')
    })
    return () => abort.current?.abort()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages])

  async function send(nextMode: TutorMode, text: string) {
    if (busy || !text.trim()) return
    const convoMode = mode ?? nextMode
    const history: ChatMessage[] = [...messages, { role: 'user', content: text.trim() }]
    setMode(convoMode)
    setMessages([...history, { role: 'assistant', content: '' }])
    setDraft('')
    setError('')
    setNotice('')
    setBusy(true)
    abort.current = new AbortController()
    let answer = ''
    try {
      const result = await streamTutor({ day: day.day, mode: convoMode, messages: history }, (chunk) => {
        answer += chunk
        setMessages([...history, { role: 'assistant', content: answer }])
      }, abort.current.signal)
      if (result.notice) setNotice(result.notice)
      setStatus((s) => (s ? { ...s, used: s.used + 1 } : s))
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      if (e instanceof ApiError && e.status === 401) return onSessionExpired()
      setError(e instanceof Error ? e.message : 'Something went wrong')
      // Drop the failed turn so the user can retry it.
      setMessages(answer ? [...history, { role: 'assistant', content: answer }] : messages)
      if (!answer) setDraft(text)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    abort.current?.abort()
    setMessages([]); setMode(null); setError(''); setNotice(''); setShowReview(false)
  }

  const left = status ? Math.max(0, status.limit - status.used) : null

  return (
    <aside className="tutor" aria-label="AI tutor">
      <header className="tutor-head">
        <div>
          <div className="eyebrow">AI tutor · Day {day.day}</div>
          <div className="tutor-task">{day.task}</div>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close tutor">✕</button>
      </header>

      <div className="tutor-body">
        {status && !status.configured && (
          <div className="callout warn">
            The AI tutor isn't set up on this server yet. Whoever runs the server needs to set <code>ANTHROPIC_API_KEY</code> and restart it.
          </div>
        )}

        {messages.length === 0 && status?.configured && (
          <div className="tutor-start">
            <p>How can I help with today's task?</p>
            {STARTERS.map((s) => (
              <button key={s.mode} className="starter" disabled={busy} onClick={() => send(s.mode, s.text)}>{s.label}</button>
            ))}
            <button className="starter" onClick={() => setShowReview((v) => !v)}>🔍 Review my work</button>
            {showReview && (
              <div className="review-box">
                <textarea
                  value={reviewDraft}
                  onChange={(e) => setReviewDraft(e.target.value)}
                  placeholder="Paste your code, README, or describe what you built. (The tutor can't open links, so paste the important parts.)"
                  rows={8}
                />
                <button className="primary" disabled={busy || !reviewDraft.trim()} onClick={() => send('review', reviewDraft)}>Send for review</button>
              </div>
            )}
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === 'assistant'
              ? (m.content ? <Markdown text={m.content} /> : <span className="typing">Thinking…</span>)
              : <div className="user-text">{m.content}</div>}
          </div>
        ))}
        {notice && <div className="callout">{notice}</div>}
        {error && <div className="callout err">{error}</div>}
        <div ref={endRef} />
      </div>

      {status?.configured && (
        <footer className="tutor-foot">
          <form onSubmit={(e) => { e.preventDefault(); send(mode ?? 'chat', draft) }}>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(mode ?? 'chat', draft) } }}
              placeholder={messages.length ? 'Reply… (Enter to send, Shift+Enter for a new line)' : 'Or ask anything about today\'s task…'}
              rows={2}
              disabled={busy}
            />
            <button className="primary" disabled={busy || !draft.trim()}>{busy ? '…' : 'Send'}</button>
          </form>
          <div className="tutor-meta">
            {left !== null && <span>{left} of {status.limit} messages left today</span>}
            {busy
              ? <button className="link-btn" onClick={() => abort.current?.abort()}>Stop</button>
              : messages.length > 0 && <button className="link-btn" onClick={reset}>New conversation</button>}
          </div>
        </footer>
      )}
    </aside>
  )
}
