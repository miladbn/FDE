import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DAYS, DEFAULT_START, MONTHS, TOTAL_HOURS, TYPE_COLORS, WEEKS, WEEK_GOALS,
  addDays, dayIndexForToday, fmtDate, ytSearch, ytThumb, ytWatch,
  type Day, type TaskType,
} from './data'
import { ApiError, api, clearLegacyProgress, readLegacyProgress, type Progress } from './api'
import AuthScreen from './AuthScreen'

const TYPES: TaskType[] = ['Learn', 'Build', 'Practice', 'Career', 'Review']

type Session = { username: string; progress: Progress }

/** Checks who is logged in, then shows either the login screen or that user's planner. */
export default function App() {
  const [session, setSession] = useState<Session | null | 'loading'>('loading')
  const [loadError, setLoadError] = useState('')

  const loadUser = async (username: string) => {
    try {
      const progress = await api.getProgress()
      setSession({ username, progress })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setSession(null)
      else setLoadError('Could not reach the server. Is it running? (npm run dev)')
    }
  }

  useEffect(() => {
    api.me()
      .then((me) => loadUser(me.username))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) setSession(null)
        else setLoadError('Could not reach the server. Is it running? (npm run dev)')
      })
  }, [])

  if (loadError) return <div className="center-msg">{loadError}</div>
  if (session === 'loading') return <div className="center-msg">Loading…</div>
  if (!session) return <AuthScreen onAuthed={loadUser} />

  return (
    <Planner
      key={session.username}
      username={session.username}
      initial={session.progress}
      onLogout={async () => { await api.logout().catch(() => {}); setSession(null) }}
      onSessionExpired={() => setSession(null)}
    />
  )
}

type SaveState = 'saved' | 'saving' | 'error'

interface PlannerProps {
  username: string
  initial: Progress
  onLogout: () => void
  onSessionExpired: () => void
}

function Planner({ username, initial, onLogout, onSessionExpired }: PlannerProps) {
  const [startDate, setStartDate] = useState(initial.startDate ?? DEFAULT_START)
  const [done, setDone] = useState<Record<number, boolean>>(initial.done ?? {})
  const [watched, setWatched] = useState<Record<string, boolean>>(initial.watched ?? {})
  const [notes, setNotes] = useState<Record<number, string>>(initial.notes ?? {})
  const [filter, setFilter] = useState<TaskType | 'All'>('All')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [legacy, setLegacy] = useState(() => readLegacyProgress())

  // Save to the server shortly after any change (debounced), and once more if the tab closes mid-save.
  const current: Progress = { startDate, done, watched, notes }
  const pending = useRef<Progress | null>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    pending.current = current
    setSaveState('saving')
    const t = setTimeout(async () => {
      const snapshot = pending.current
      if (!snapshot) return
      try {
        await api.saveProgress(snapshot)
        if (pending.current === snapshot) { pending.current = null; setSaveState('saved') }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) onSessionExpired()
        else setSaveState('error')
      }
    }, 600)
    return () => clearTimeout(t)
  }, [startDate, done, watched, notes]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const flush = () => { if (pending.current) api.saveProgress(pending.current, true).catch(() => {}) }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])

  const importLegacy = () => {
    if (!legacy) return
    setDone((p) => ({ ...legacy.done, ...p }))
    setWatched((p) => ({ ...legacy.watched, ...p }))
    setNotes((p) => ({ ...legacy.notes, ...p }))
    if (legacy.startDate) setStartDate(legacy.startDate)
    clearLegacyProgress()
    setLegacy(null)
  }
  const dismissLegacy = () => { clearLegacyProgress(); setLegacy(null) }

  const todayIdx = dayIndexForToday(startDate)
  const todayWeek = DAYS.find((d) => d.day === todayIdx)?.week
  const nextUp = DAYS.find((d) => !done[d.day])

  const [week, setWeek] = useState<number>(() => todayWeek ?? nextUp?.week ?? 1)

  const stats = useMemo(() => {
    const daysDone = DAYS.filter((d) => done[d.day]).length
    const hoursDone = DAYS.filter((d) => done[d.day]).reduce((s, d) => s + d.hours, 0)
    const allVideos = new Set(DAYS.flatMap((d) => d.videos.map((v) => v.id)))
    const videosWatched = [...allVideos].filter((id) => watched[id]).length
    return { daysDone, hoursDone, videosWatched, videosTotal: allVideos.size }
  }, [done, watched])

  const weekDays = DAYS.filter((d) => d.week === week)
  const shownDays = filter === 'All' ? weekDays : weekDays.filter((d) => d.type === filter)
  const weekInfo = WEEKS.find((w) => w.week === week)!
  const weekDone = weekDays.filter((d) => done[d.day]).length
  const weekHours = weekDays.reduce((s, d) => s + d.hours, 0)

  const goToDay = (d: Day) => {
    setWeek(d.week)
    setFilter('All')
    setTimeout(() => document.getElementById(`day-${d.day}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const resetAll = () => {
    if (confirm('Reset all your progress, watched videos and notes? This cannot be undone.')) {
      setDone({}); setWatched({}); setNotes({})
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">FDE</span>
          <div>
            <div className="brand-title">90-Day Switch</div>
            <div className="brand-sub">Forward Deployed Engineer path</div>
          </div>
        </div>

        {[1, 2, 3].map((m) => (
          <nav key={m} className="month">
            <div className="month-name">{MONTHS[m].name}</div>
            {WEEKS.filter((w) => w.month === m).map((w) => {
              const days = DAYS.filter((d) => d.week === w.week)
              const n = days.filter((d) => done[d.day]).length
              return (
                <button
                  key={w.week}
                  className={`week-btn ${w.week === week ? 'active' : ''} ${n === days.length ? 'complete' : ''}`}
                  onClick={() => { setWeek(w.week); setFilter('All'); window.scrollTo({ top: 0 }) }}
                >
                  <span className="week-num">W{w.week}</span>
                  <span className="week-title">
                    {w.title}
                    {w.week === todayWeek && <em className="now-dot" title="This week">●</em>}
                  </span>
                  <span className="week-count">{n}/{days.length}</span>
                  <span className="week-bar"><i style={{ width: `${(n / days.length) * 100}%` }} /></span>
                </button>
              )
            })}
          </nav>
        ))}

        <div className="side-foot">
          <div className="user-box">
            <div className="avatar">{username.slice(0, 1).toUpperCase()}</div>
            <div className="user-info">
              <div className="user-name">{username}</div>
              <div className={`save-state ${saveState}`}>
                {saveState === 'saved' ? 'All progress saved' : saveState === 'saving' ? 'Saving…' : 'Not saved — retrying on next change'}
              </div>
            </div>
            <button className="link-btn" onClick={onLogout}>Log out</button>
          </div>
          <label className="start-date">
            Start date
            <input type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
          </label>
          <button className="link-btn" onClick={resetAll}>Reset progress</button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <Stat label="Days done" value={`${stats.daysDone}`} of="90" pct={stats.daysDone / 90} />
          <Stat label="Hours done" value={`${stats.hoursDone}`} of={`${TOTAL_HOURS} h`} pct={stats.hoursDone / TOTAL_HOURS} />
          <Stat label="Videos watched" value={`${stats.videosWatched}`} of={`${stats.videosTotal}`} pct={stats.videosWatched / stats.videosTotal} />
          <div className="today-box">
            <div className="stat-label">Today</div>
            <div className="today-val">
              {todayIdx < 1 ? `Starts in ${1 - todayIdx} day${todayIdx === 0 ? '' : 's'}` : todayIdx > 90 ? 'Plan finished' : `Day ${todayIdx} of 90`}
            </div>
          </div>
        </header>

        {legacy && (
          <section className="legacy">
            <span>This browser has progress saved from before accounts existed. Add it to <strong>{username}</strong>?</span>
            <span className="legacy-actions">
              <button className="primary" onClick={importLegacy}>Import it</button>
              <button className="link-btn" onClick={dismissLegacy}>Discard</button>
            </span>
          </section>
        )}

        {nextUp && (
          <section className="next-up">
            <div>
              <div className="eyebrow">Next step · Day {nextUp.day} · {fmtDate(addDays(startDate, nextUp.day - 1))}</div>
              <p>{nextUp.task}</p>
            </div>
            <button className="primary" onClick={() => goToDay(nextUp)}>Go to step →</button>
          </section>
        )}

        <section className="week-head">
          <div className="eyebrow">Month {weekInfo.month} · Week {week} of 13</div>
          <h1>{weekInfo.title}</h1>
          <p className="goal"><strong>By the end of this week:</strong> {WEEK_GOALS[week]}</p>
          <div className="week-meta">
            <span>{weekDone}/{weekDays.length} days done</span>
            <span>{weekHours} hours planned</span>
            <span>{fmtDate(addDays(startDate, weekDays[0].day - 1))} – {fmtDate(addDays(startDate, weekDays[weekDays.length - 1].day - 1))}</span>
          </div>
          <div className="filters">
            {(['All', ...TYPES] as const).map((t) => (
              <button
                key={t}
                className={`chip ${filter === t ? 'on' : ''}`}
                style={t !== 'All' ? ({ '--c': TYPE_COLORS[t] } as React.CSSProperties) : undefined}
                onClick={() => setFilter(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </section>

        <ol className="steps">
          {shownDays.map((d) => (
            <DayCard
              key={d.day}
              d={d}
              date={addDays(startDate, d.day - 1)}
              isToday={d.day === todayIdx}
              isDone={!!done[d.day]}
              toggleDone={() => setDone((p) => ({ ...p, [d.day]: !p[d.day] }))}
              watched={watched}
              toggleWatched={(id) => setWatched((p) => ({ ...p, [id]: !p[id] }))}
              note={notes[d.day] ?? ''}
              setNote={(v) => setNotes((p) => ({ ...p, [d.day]: v }))}
            />
          ))}
          {shownDays.length === 0 && <li className="empty">No {filter} tasks this week.</li>}
        </ol>

        <div className="pager">
          <button disabled={week === 1} onClick={() => { setWeek(week - 1); window.scrollTo({ top: 0 }) }}>← Previous week</button>
          <button disabled={week === 13} onClick={() => { setWeek(week + 1); window.scrollTo({ top: 0 }) }}>Next week →</button>
        </div>
      </main>
    </div>
  )
}

function Stat({ label, value, of, pct }: { label: string; value: string; of: string; pct: number }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-val">{value} <small>/ {of}</small></div>
      <div className="bar"><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
    </div>
  )
}

interface DayCardProps {
  d: Day
  date: Date
  isToday: boolean
  isDone: boolean
  toggleDone: () => void
  watched: Record<string, boolean>
  toggleWatched: (id: string) => void
  note: string
  setNote: (v: string) => void
}

function DayCard({ d, date, isToday, isDone, toggleDone, watched, toggleWatched, note, setNote }: DayCardProps) {
  const [showNotes, setShowNotes] = useState(note.length > 0)
  return (
    <li id={`day-${d.day}`} className={`step ${isDone ? 'done' : ''} ${isToday ? 'today' : ''}`}>
      <button className="check" onClick={toggleDone} aria-label={isDone ? 'Mark not done' : 'Mark done'}>
        {isDone ? '✓' : d.day}
      </button>

      <div className="step-body">
        <div className="step-top">
          <span className="day-label">Day {d.day}</span>
          <span className="date">{fmtDate(date)}</span>
          {isToday && <span className="today-chip">Today</span>}
          <span className="type" style={{ '--c': TYPE_COLORS[d.type] } as React.CSSProperties}>{d.type}</span>
          <span className="hours">{d.hours} h</span>
        </div>

        <p className="task">{d.task}</p>

        <dl className="meta">
          {d.resource && (<><dt>Read</dt><dd>{d.resource}</dd></>)}
          {d.deliverable && (<><dt>Deliverable</dt><dd>{d.deliverable}</dd></>)}
        </dl>

        {d.videos.length > 0 && (
          <div className="videos">
            {d.videos.map((v) => (
              <div key={v.id} className={`video ${watched[v.id] ? 'seen' : ''}`}>
                <a href={ytWatch(v.id)} target="_blank" rel="noreferrer" className="thumb">
                  <img src={ytThumb(v.id)} alt="" loading="lazy" />
                  <span className="play">▶</span>
                </a>
                <div className="video-info">
                  <a href={ytWatch(v.id)} target="_blank" rel="noreferrer" className="video-title">{v.title}</a>
                  {v.channel && <div className="channel">{v.channel}</div>}
                  <label className="seen-toggle">
                    <input type="checkbox" checked={!!watched[v.id]} onChange={() => toggleWatched(v.id)} />
                    Watched
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="step-actions">
          <a href={ytSearch(d.search)} target="_blank" rel="noreferrer">
            {d.videos.length ? 'More lessons on YouTube' : 'Find lessons on YouTube'}: “{d.search}” ↗
          </a>
          <button className="link-btn" onClick={() => setShowNotes((s) => !s)}>
            {showNotes ? 'Hide notes' : note ? 'Notes ✎' : 'Add notes'}
          </button>
          <button className={`done-btn ${isDone ? 'on' : ''}`} onClick={toggleDone}>
            {isDone ? 'Done ✓' : 'Mark done'}
          </button>
        </div>

        {showNotes && (
          <textarea
            className="notes"
            placeholder="What did you learn? What was hard? Links to your repo…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </div>
    </li>
  )
}
