import { useState } from 'react'
import { DAYS, WEEKS } from './data'
import { Modal } from './ui'

/** Every deliverable link you've added, grouped by week, ready to copy into a CV or portfolio. */
export default function MyWork({ links, done, onClose }: { links: Record<number, string>; done: Record<number, boolean>; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const withLinks = DAYS.filter((d) => links[d.day])
  const doneWithout = DAYS.filter((d) => done[d.day] && !links[d.day] && d.deliverable).length

  const markdown = WEEKS.map((w) => {
    const items = withLinks.filter((d) => d.week === w.week)
    if (!items.length) return ''
    return `### Week ${w.week}: ${w.title}\n` + items.map((d) => `- Day ${d.day} – ${d.deliverable ?? d.task}: ${links[d.day]}`).join('\n')
  }).filter(Boolean).join('\n\n')

  return (
    <Modal title="My work" onClose={onClose} wide>
      <p className="muted">
        {withLinks.length} link{withLinks.length === 1 ? '' : 's'} saved.
        {doneWithout > 0 && ` ${doneWithout} finished day${doneWithout === 1 ? ' has' : 's have'} no link yet. Add one under "Your work" on that day.`}
      </p>
      {withLinks.length === 0 ? (
        <div className="empty-state">Add a link to your repo, PR or demo video on any day, and it shows up here.</div>
      ) : (
        <>
          <button className="primary" onClick={() => navigator.clipboard.writeText(markdown).then(() => setCopied(true))}>
            {copied ? 'Copied ✓' : 'Copy as Markdown'}
          </button>
          {WEEKS.map((w) => {
            const items = withLinks.filter((d) => d.week === w.week)
            if (!items.length) return null
            return (
              <section key={w.week} className="work-week">
                <h3>Week {w.week} · {w.title}</h3>
                <ul>
                  {items.map((d) => (
                    <li key={d.day}>
                      <span className="work-day">Day {d.day}</span>
                      <span className="work-what">{d.deliverable ?? d.task}</span>
                      <a href={links[d.day]} target="_blank" rel="noreferrer noopener">{links[d.day].replace(/^https?:\/\//, '')}</a>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </>
      )}
    </Modal>
  )
}
