import { addDays } from './data'
import { isoDate, streaks } from './schedule'

const WEEKS_SHOWN = 18

/** GitHub-style grid of study days plus current and longest streak. */
export default function Activity({ activity }: { activity: Record<string, number> }) {
  const { current, longest, activeDays } = streaks(activity)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // Start on the Monday WEEKS_SHOWN-1 weeks before this week's Monday.
  const mondayOffset = (today.getDay() + 6) % 7
  const start = addDays(isoDate(today), -mondayOffset - (WEEKS_SHOWN - 1) * 7)

  const columns = Array.from({ length: WEEKS_SHOWN }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(isoDate(start), w * 7 + d)
      const key = isoDate(date)
      const n = activity[key] ?? 0
      const level = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4
      return { key, n, level, future: date > today }
    }),
  )

  return (
    <section className="activity">
      <div className="streaks">
        <div><span className="big">{current}</span><span className="lbl">day streak{current === 1 ? '' : 's'} {current > 0 ? '🔥' : ''}</span></div>
        <div><span className="big">{longest}</span><span className="lbl">longest streak</span></div>
        <div><span className="big">{activeDays}</span><span className="lbl">days studied</span></div>
      </div>
      <div className="heatmap" role="img" aria-label={`Activity over the last ${WEEKS_SHOWN} weeks`}>
        {columns.map((col, i) => (
          <div className="hm-col" key={i}>
            {col.map((c) => (
              <i key={c.key} className={`hm l${c.level} ${c.future ? 'future' : ''}`} title={c.future ? '' : `${c.key}: ${c.n} update${c.n === 1 ? '' : 's'}`} />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
