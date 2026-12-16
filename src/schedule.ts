import { DAYS, addDays, type Day } from './data'

/** Local calendar date as YYYY-MM-DD. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const todayIso = () => isoDate(new Date())

export function fromIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const dayDiff = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 86_400_000)

export interface Schedule {
  /** Date each plan day is scheduled on. */
  dates: Map<number, Date>
  /** Undone days whose original date is already past. */
  behindBy: number
  /** Date of the last plan day under this schedule. */
  finish: Date
}

/**
 * Without catch-up, every day keeps its planned date.
 * With catch-up, done days keep their date and each undone day moves to
 * today or later, one day at a time, in plan order.
 */
export function computeSchedule(startIso: string, done: Record<number, boolean>, catchUp: boolean, now = new Date()): Schedule {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dates = new Map<number, Date>()
  let behindBy = 0
  let cursor = today
  for (const d of DAYS) {
    const planned = addDays(startIso, d.day - 1)
    if (!done[d.day] && planned < today) behindBy++
    if (!catchUp || done[d.day]) {
      dates.set(d.day, planned)
      continue
    }
    const date = planned > cursor ? planned : cursor
    dates.set(d.day, date)
    cursor = addDays(isoDate(date), 1)
  }
  return { dates, behindBy, finish: dates.get(DAYS[DAYS.length - 1].day)! }
}

/** Days scheduled for today (normally one). */
export function daysOnDate(schedule: Schedule, date: Date): Day[] {
  return DAYS.filter((d) => dayDiff(schedule.dates.get(d.day)!, date) === 0)
}

/** Warn when a week's remaining hours no longer fit comfortably before its last day. */
export function weekLoad(weekDays: Day[], schedule: Schedule, done: Record<number, boolean>, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const remaining = weekDays.filter((d) => !done[d.day])
  const remainingHours = remaining.reduce((s, d) => s + d.hours, 0)
  if (!remaining.length) return null
  const lastDate = weekDays.map((d) => schedule.dates.get(d.day)!).reduce((a, b) => (a > b ? a : b))
  const daysLeft = Math.max(1, dayDiff(lastDate, today) + 1)
  const perDay = remainingHours / daysLeft
  const firstDate = schedule.dates.get(weekDays[0].day)!
  if (firstDate > today) return null // week hasn't started
  return { remainingHours, daysLeft, perDay, overloaded: perDay > 4 }
}

/** Current streak (ending today, or yesterday if nothing yet today) and longest streak. */
export function streaks(activity: Record<string, number>, now = new Date()) {
  const has = (d: Date) => (activity[isoDate(d)] ?? 0) > 0
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let current = 0
  let d = has(today) ? today : addDays(isoDate(today), -1)
  while (has(d)) { current++; d = addDays(isoDate(d), -1) }

  const dates = Object.keys(activity).filter((k) => activity[k] > 0).sort()
  let longest = 0
  let run = 0
  let prev: Date | null = null
  for (const k of dates) {
    const cur = fromIso(k)
    run = prev && dayDiff(cur, prev) === 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = cur
  }
  return { current, longest, activeDays: dates.length }
}
