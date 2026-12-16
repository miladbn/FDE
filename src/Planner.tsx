import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  DAYS, DEFAULT_START, MONTHS, TOTAL_HOURS, TYPE_COLORS, WEEKS, WEEK_GOALS, addDays, fmtDate,
  type Day, type TaskType,
} from './data'
import { ApiError, api, clearLegacyProgress, readLegacyProgress, type Progress } from './api'
import { computeSchedule, daysOnDate, isoDate, todayIso, weekLoad } from './schedule'
import { useTheme } from './theme'
import Activity from './Activity'
import DayCard from './DayCard'
import MyWork from './MyWork'
import Quiz from './Quiz'
import Settings from './Settings'
import Tutor from './Tutor'

const TYPES: TaskType[] = ['Learn', 'Build', 'Practice', 'Career', 'Review']
type SaveState = 'saved' | 'saving' | 'error'

interface Props {
  username: string
  initial: Progress
  /** Mentor view: nothing can be changed and nothing is saved. */
  readOnly?: boolean
  banner?: ReactNode
  onLogout?: () => void
  onSessionExpired?: () => void
}

export default function Planner({ username, initial, readOnly = false, banner, onLogout, onSessionExpired = () => {} }: Props) {
  const [p, setP] = useState<Progress>(initial)
  const [filter, setFilter] = useState<TaskType | 'All'>('All')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [legacy, setLegacy] = useState(() => (readOnly ? null : readLegacyProgress()))
  const [tutorDay, setTutorDay] = useState<Day | null>(null)
  const [modal, setModal] = useState<'settings' | 'work' | null>(null)
  const [theme, setTheme] = useTheme()

  const startDate = p.startDate ?? DEFAULT_START
  const schedule = useMemo(() => computeSchedule(startDate, p.done, p.catchUp), [startDate, p.done, p.catchUp])
  const todayDays = daysOnDate(schedule, new Date())
  const todayDay = todayDays.find((d) => !p.done[d.day]) ?? todayDays[0]
  const nextUp = DAYS.find((d) => !p.done[d.day])
  const [week, setWeek] = useState<number>(() => todayDay?.week ?? nextUp?.week ?? 1)

  /** Apply a change; most changes also count as study activity for today. */
  const update = (fn: (prev: Progress) => Progress, activity: 'count' | 'touch' | 'none' = 'count') => {
    if (readOnly) return
    setP((prev) => {
      const next = fn(prev)
      if (activity === 'none') return next
      const t = todayIso()
      const cur = prev.activity[t] ?? 0
      return { ...next, activity: { ...next.activity, [t]: activity === 'count' ? cur + 1 : Math.max(cur, 1) } }
    })
  }

  // ---- saving: debounced PUT after each change, flushed if the tab closes ----
  const pending = useRef<Progress | null>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (readOnly) return
    if (firstRender.current) { firstRender.current = false; return }
    pending.current = p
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
  }, [p]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (readOnly) return
    const flush = () => { if (pending.current) api.saveProgress(pending.current, true).catch(() => {}) }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [readOnly])

  const stats = useMemo(() => {
    const doneDays = DAYS.filter((d) => p.done[d.day])
    const allVideos = new Set(DAYS.flatMap((d) => d.videos.map((v) => v.id)))
    return {
      daysDone: doneDays.length,
      hoursDone: doneDays.reduce((s, d) => s + d.hours, 0),
      actualHours: Object.values(p.hours).reduce((s, h) => s + h, 0),
      plannedForLogged: DAYS.filter((d) => p.hours[d.day]).reduce((s, d) => s + d.hours, 0),
      videosWatched: [...allVideos].filter((id) => p.watched[id]).length,
      videosTotal: allVideos.size,
      links: Object.keys(p.links).length,
    }
  }, [p.done, p.watched, p.hours, p.links])

  const weekDays = DAYS.filter((d) => d.week === week)
  const shownDays = filter === 'All' ? weekDays : weekDays.filter((d) => d.type === filter)
  const weekInfo = WEEKS.find((w) => w.week === week)!
  const weekDone = weekDays.filter((d) => p.done[d.day]).length
  const weekHours = weekDays.reduce((s, d) => s + d.hours, 0)
  const weekActual = weekDays.reduce((s, d) => s + (p.hours[d.day] ?? 0), 0)
  const load = readOnly ? null : weekLoad(weekDays, schedule, p.done)
  const dateOf = (d: Day) => schedule.dates.get(d.day)!
  const plannedOf = (d: Day) => addDays(startDate, d.day - 1)

  const goToDay = (d: Day) => {
    setWeek(d.week)
    setFilter('All')
    setTimeout(() => document.getElementById(`day-${d.day}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }
  const goWeek = (w: number) => { setWeek(w); setFilter('All'); window.scrollTo({ top: 0 }) }

  const importLegacy = () => {
    if (!legacy) return
    update((prev) => ({
      ...prev,
      done: { ...legacy.done, ...prev.done },
      watched: { ...legacy.watched, ...prev.watched },
      notes: { ...legacy.notes, ...prev.notes },
      startDate: legacy.startDate ?? prev.startDate,
    }), 'none')
    clearLegacyProgress()
    setLegacy(null)
  }

  const resetAll = () => {
    if (confirm('Reset all your progress, watched videos, notes, links, hours and quiz scores? This cannot be undone.')) {
      update((prev) => ({ ...prev, done: {}, watched: {}, notes: {}, links: {}, hours: {}, quizzes: {}, catchUp: false }), 'none')
    }
  }

  return (
    <div className={`app ${tutorDay ? 'with-tutor' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">FDE</span>
          <div>
            <div className="brand-title">90-Day Switch</div>
            <div className="brand-sub">{readOnly ? `${username}'s progress` : 'Forward Deployed Engineer path'}</div>
          </div>
        </div>

        {[1, 2, 3].map((m) => (
          <nav key={m} className="month">
            <div className="month-name">{MONTHS[m].name}</div>
            {WEEKS.filter((w) => w.month === m).map((w) => {
              const days = DAYS.filter((d) => d.week === w.week)
              const n = days.filter((d) => p.done[d.day]).length
              const quiz = p.quizzes[w.week]
              return (
                <button
                  key={w.week}
                  className={`week-btn ${w.week === week ? 'active' : ''} ${n === days.length ? 'complete' : ''}`}
                  onClick={() => goWeek(w.week)}
                >
                  <span className="week-num">W{w.week}</span>
                  <span className="week-title">
                    {w.title}
                    {w.week === todayDay?.week && <em className="now-dot" title="This week">●</em>}
                  </span>
                  <span className="week-count">{n}/{days.length}{quiz ? ` · ${quiz.score}/${quiz.total}` : ''}</span>
                  <span className="week-bar"><i style={{ width: `${(n / days.length) * 100}%` }} /></span>
                </button>
              )
            })}
          </nav>
        ))}

        <div className="side-foot">
          <button className="side-link" onClick={() => setModal('work')}>📎 My work <span>{stats.links} link{stats.links === 1 ? '' : 's'}</span></button>
          {!readOnly && (
            <>
              <div className="user-box">
                <div className="avatar">{username.slice(0, 1).toUpperCase()}</div>
                <div className="user-info">
                  <div className="user-name">{username}</div>
                  <div className={`save-state ${saveState}`}>
                    {saveState === 'saved' ? 'All progress saved' : saveState === 'saving' ? 'Saving…' : 'Not saved. Retrying on next change'}
                  </div>
                </div>
              </div>
              <div className="side-actions">
                <button className="link-btn" onClick={() => setModal('settings')}>⚙️ Settings</button>
                <button className="link-btn" onClick={onLogout}>Log out</button>
              </div>
              <label className="start-date">
                Start date
                <input type="date" value={startDate} onChange={(e) => e.target.value && update((prev) => ({ ...prev, startDate: e.target.value }), 'none')} />
              </label>
              <button className="link-btn" onClick={resetAll}>Reset progress</button>
            </>
          )}
          {readOnly && (
            <button className="link-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? '☀️ Light mode' : '🌙 Dark mode'}
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        {banner}
        <header className="topbar">
          <Stat label="Days done" value={`${stats.daysDone}`} of="90" pct={stats.daysDone / 90} />
          <Stat
            label="Hours done"
            value={`${stats.hoursDone}`}
            of={`${TOTAL_HOURS} h`}
            pct={stats.hoursDone / TOTAL_HOURS}
            sub={stats.actualHours ? `Logged ${stats.actualHours} h vs ${stats.plannedForLogged} h planned` : undefined}
          />
          <Stat label="Videos watched" value={`${stats.videosWatched}`} of={`${stats.videosTotal}`} pct={stats.videosWatched / stats.videosTotal} />
          <div className="today-box">
            <div className="stat-label">Today</div>
            <div className="today-val">
              {!nextUp ? 'Plan finished 🎉' : todayDay ? `Day ${todayDay.day} of 90` : schedule.dates.get(1)! > new Date() ? 'Starts soon' : 'Plan finished'}
            </div>
            <div className="today-sub">Finish: {fmtDate(schedule.finish)}</div>
          </div>
        </header>

        <Activity activity={p.activity} />

        {!readOnly && schedule.behindBy > 0 && !p.catchUp && (
          <section className="callout warn row">
            <span>You're <strong>{schedule.behindBy} day{schedule.behindBy === 1 ? '' : 's'} behind</strong> the original plan. Catch-up mode moves the remaining days forward from today.</span>
            <button className="primary" onClick={() => update((prev) => ({ ...prev, catchUp: true }), 'none')}>Turn on catch-up</button>
          </section>
        )}
        {!readOnly && p.catchUp && (
          <section className="callout row">
            <span>Catch-up mode is on. Unfinished days start from today. New finish date: <strong>{fmtDate(schedule.finish)}</strong>.</span>
            <button className="link-btn" onClick={() => update((prev) => ({ ...prev, catchUp: false }), 'none')}>Use original dates</button>
          </section>
        )}

        {legacy && (
          <section className="callout warn row">
            <span>This browser has progress saved from before accounts existed. Add it to <strong>{username}</strong>?</span>
            <span className="btn-row">
              <button className="primary" onClick={importLegacy}>Import it</button>
              <button className="link-btn" onClick={() => { clearLegacyProgress(); setLegacy(null) }}>Discard</button>
            </span>
          </section>
        )}

        {nextUp && !readOnly && (
          <section className="next-up">
            <div>
              <div className="eyebrow">Next step · Day {nextUp.day} · {fmtDate(dateOf(nextUp))}</div>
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
            <span>{weekHours} h planned{weekActual ? ` · ${weekActual} h logged` : ''}</span>
            <span>{fmtDate(dateOf(weekDays[0]))} – {fmtDate(dateOf(weekDays[weekDays.length - 1]))}</span>
          </div>
          {load?.overloaded && (
            <div className="callout warn small">
              ⚠️ This week has <strong>{load.remainingHours} h</strong> left over {load.daysLeft} day{load.daysLeft === 1 ? '' : 's'} (about {load.perDay.toFixed(1)} h a day).
              {p.catchUp ? ' Consider spreading work into the weekend.' : ' Turn on catch-up mode to spread it out.'}
            </div>
          )}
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
              key={`${d.day}-${p.links[d.day] ?? ''}-${p.hours[d.day] ?? ''}`}
              d={d}
              date={dateOf(d)}
              moved={isoDate(dateOf(d)) !== isoDate(plannedOf(d))}
              isToday={d.day === todayDay?.day}
              readOnly={readOnly}
              isDone={!!p.done[d.day]}
              watched={p.watched}
              note={p.notes[d.day] ?? ''}
              link={p.links[d.day] ?? ''}
              hours={p.hours[d.day]}
              toggleDone={() => update((prev) => ({ ...prev, done: { ...prev.done, [d.day]: !prev.done[d.day] } }))}
              toggleWatched={(id) => update((prev) => ({ ...prev, watched: { ...prev.watched, [id]: !prev.watched[id] } }))}
              setNote={(v) => update((prev) => ({ ...prev, notes: { ...prev.notes, [d.day]: v } }), 'touch')}
              setLink={(v) => update((prev) => {
                const links = { ...prev.links }
                if (v) links[d.day] = v
                else delete links[d.day]
                return { ...prev, links }
              })}
              setHours={(v) => update((prev) => {
                const hours = { ...prev.hours }
                if (v) hours[d.day] = v
                else delete hours[d.day]
                return { ...prev, hours }
              })}
              openTutor={() => setTutorDay(d)}
            />
          ))}
          {shownDays.length === 0 && <li className="empty">No {filter} tasks this week.</li>}
        </ol>

        <Quiz
          key={week}
          week={week}
          result={p.quizzes[week]}
          readOnly={readOnly}
          onSave={(score, total) => update((prev) => ({ ...prev, quizzes: { ...prev.quizzes, [week]: { score, total, at: todayIso() } } }))}
        />

        <div className="pager">
          <button disabled={week === 1} onClick={() => goWeek(week - 1)}>← Previous week</button>
          <button disabled={week === 13} onClick={() => goWeek(week + 1)}>Next week →</button>
        </div>
      </main>

      {tutorDay && (
        <Tutor
          key={tutorDay.day}
          day={tutorDay}
          link={p.links[tutorDay.day]}
          onClose={() => setTutorDay(null)}
          onSessionExpired={onSessionExpired}
        />
      )}

      {modal === 'work' && <MyWork links={p.links} done={p.done} onClose={() => setModal(null)} />}
      {modal === 'settings' && (
        <Settings
          username={username}
          theme={theme}
          setTheme={setTheme}
          onImport={(imported) => update(() => imported, 'none')}
          onDeleted={() => onLogout?.()}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}

function Stat({ label, value, of, pct, sub }: { label: string; value: string; of: string; pct: number; sub?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-val">{value} <small>/ {of}</small></div>
      <div className="bar"><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}
