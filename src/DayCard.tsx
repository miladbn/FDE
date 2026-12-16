import { useState } from 'react'
import { TYPE_COLORS, fmtDate, ytSearch, ytThumb, ytWatch, type Day } from './data'

interface Props {
  d: Day
  date: Date
  moved: boolean
  isToday: boolean
  readOnly: boolean
  isDone: boolean
  watched: Record<string, boolean>
  note: string
  link: string
  hours?: number
  toggleDone: () => void
  toggleWatched: (id: string) => void
  setNote: (v: string) => void
  setLink: (v: string) => void
  setHours: (v: number | null) => void
  openTutor: () => void
}

const isUrl = (v: string) => {
  try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:' } catch { return false }
}

export default function DayCard(p: Props) {
  const { d, date, isToday, readOnly, isDone, watched } = p
  const [showNotes, setShowNotes] = useState(p.note.length > 0)
  const [linkDraft, setLinkDraft] = useState(p.link)
  const [hoursDraft, setHoursDraft] = useState(p.hours ? String(p.hours) : '')
  const linkError = linkDraft.trim() !== '' && !isUrl(linkDraft.trim())

  const commitLink = () => {
    const v = linkDraft.trim()
    if (v === p.link || (v && !isUrl(v))) return
    p.setLink(v)
  }
  const commitHours = () => {
    const n = Number(hoursDraft)
    if (hoursDraft.trim() === '') p.setHours(null)
    else if (Number.isFinite(n) && n > 0 && n <= 24) p.setHours(Math.round(n * 4) / 4)
  }

  return (
    <li id={`day-${d.day}`} className={`step ${isDone ? 'done' : ''} ${isToday ? 'today' : ''}`}>
      <button className="check" onClick={p.toggleDone} disabled={readOnly} aria-label={isDone ? 'Mark not done' : 'Mark done'}>
        {isDone ? '✓' : d.day}
      </button>

      <div className="step-body">
        <div className="step-top">
          <span className="day-label">Day {d.day}</span>
          <span className="date">{fmtDate(date)}{p.moved && <em className="moved" title="Moved by catch-up mode"> · moved</em>}</span>
          {isToday && <span className="today-chip">Today</span>}
          <span className="type" style={{ '--c': TYPE_COLORS[d.type] } as React.CSSProperties}>{d.type}</span>
          <span className="hours">{p.hours ? <><b>{p.hours} h</b> / </> : null}{d.hours} h</span>
        </div>

        <p className="task">{d.task}</p>

        <dl className="meta">
          {d.resource && (<><dt>Read</dt><dd>{d.resource}</dd></>)}
          {d.deliverable && (<><dt>Deliverable</dt><dd>{d.deliverable}</dd></>)}
          {readOnly && p.link && (<><dt>Their work</dt><dd><a href={p.link} target="_blank" rel="noreferrer noopener">{p.link}</a></dd></>)}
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
                    <input type="checkbox" checked={!!watched[v.id]} disabled={readOnly} onChange={() => p.toggleWatched(v.id)} />
                    Watched
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        {!readOnly && (
          <div className="your-work">
            <label className="work-link">
              <span>Your work</span>
              <input
                type="url"
                inputMode="url"
                placeholder="Link to repo, PR or demo video"
                value={linkDraft}
                onChange={(e) => setLinkDraft(e.target.value)}
                onBlur={commitLink}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                aria-invalid={linkError}
              />
            </label>
            <label className="work-hours">
              <span>Actual hours</span>
              <input
                type="number"
                min={0.25}
                max={24}
                step={0.25}
                placeholder={String(d.hours)}
                value={hoursDraft}
                onChange={(e) => setHoursDraft(e.target.value)}
                onBlur={commitHours}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </label>
            {linkError && <div className="field-err">Enter a full link starting with https://</div>}
          </div>
        )}

        <div className="step-actions">
          <a href={ytSearch(d.search)} target="_blank" rel="noreferrer">More lessons on YouTube ↗</a>
          {!readOnly && <button className="link-btn tutor-btn" onClick={p.openTutor}>✨ Ask AI tutor</button>}
          {(!readOnly || p.note) && (
            <button className="link-btn" onClick={() => setShowNotes((s) => !s)}>
              {showNotes ? 'Hide notes' : p.note ? 'Notes ✎' : 'Add notes'}
            </button>
          )}
          {!readOnly && (
            <button className={`done-btn ${isDone ? 'on' : ''}`} onClick={p.toggleDone}>
              {isDone ? 'Done ✓' : 'Mark done'}
            </button>
          )}
        </div>

        {showNotes && (
          <textarea
            className="notes"
            placeholder="What did you learn? What was hard?"
            value={p.note}
            readOnly={readOnly}
            onChange={(e) => p.setNote(e.target.value)}
          />
        )}
      </div>
    </li>
  )
}
