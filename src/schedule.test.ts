import { describe, expect, it } from 'vitest'
import { computeSchedule, isoDate, streaks, weekLoad } from './schedule'
import { DAYS } from './data'

const now = new Date(2026, 11, 20) // Dec 20, 2026 = plan day 9 when starting Dec 12

describe('computeSchedule', () => {
  it('keeps planned dates without catch-up and counts days behind', () => {
    const s = computeSchedule('2026-12-12', { 1: true, 2: true }, false, now)
    expect(isoDate(s.dates.get(1)!)).toBe('2026-12-12')
    expect(isoDate(s.dates.get(90)!)).toBe('2027-03-11')
    expect(s.behindBy).toBe(6) // days 3–8 are in the past and not done
  })

  it('moves unfinished days forward from today in catch-up mode', () => {
    const s = computeSchedule('2026-12-12', { 1: true, 2: true }, true, now)
    expect(isoDate(s.dates.get(1)!)).toBe('2026-12-12') // done days keep their date
    expect(isoDate(s.dates.get(3)!)).toBe('2026-12-20') // first unfinished day is today
    expect(isoDate(s.dates.get(4)!)).toBe('2026-12-21')
    expect(isoDate(s.finish)).toBe('2027-03-17') // 6 days later than planned
  })

  it('does not pull future days earlier', () => {
    const s = computeSchedule('2027-01-01', {}, true, now)
    expect(isoDate(s.dates.get(1)!)).toBe('2027-01-01')
  })
})

describe('weekLoad', () => {
  it('flags an overloaded week', () => {
    const s = computeSchedule('2026-12-12', {}, false, now)
    const week2 = DAYS.filter((d) => d.week === 2) // Dec 19–25, 17 h
    const load = weekLoad(week2, s, {}, now)
    expect(load).toMatchObject({ remainingHours: 17, daysLeft: 6, overloaded: false })
    const lateLoad = weekLoad(week2, s, {}, new Date(2026, 11, 24))
    expect(lateLoad?.overloaded).toBe(true)
  })
})

describe('streaks', () => {
  it('counts the current and longest streak', () => {
    const activity = { '2026-12-10': 1, '2026-12-11': 2, '2026-12-12': 1, '2026-12-18': 1, '2026-12-19': 4 }
    expect(streaks(activity, now)).toEqual({ current: 2, longest: 3, activeDays: 5 })
    expect(streaks({ ...activity, '2026-12-20': 1 }, now).current).toBe(3)
  })
})
