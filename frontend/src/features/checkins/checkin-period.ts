import type { Checkin } from './checkin-store'

export const checkinRanges = ['Today', 'This week', 'This month', 'Last 90 days'] as const
export type CheckinRange = (typeof checkinRanges)[number]

export function getLocalDate() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

const dayMilliseconds = 86_400_000

function getRangeStart(today: string, range: CheckinRange) {
  const start = new Date(today)

  if (range === 'This week') {
    const daysSinceMonday = (start.getUTCDay() + 6) % 7
    start.setUTCDate(start.getUTCDate() - daysSinceMonday)
  } else if (range === 'This month') {
    start.setUTCDate(1)
  } else if (range === 'Last 90 days') {
    start.setUTCDate(start.getUTCDate() - 89)
  }

  return start
}

export function getCheckinPeriods(checkins: readonly Checkin[], today: string, range: CheckinRange) {
  if (!today) return { current: [], previous: [] }

  const start = getRangeStart(today, range)
  const span = Date.parse(today) - start.getTime() + dayMilliseconds
  const currentStart = start.toISOString().slice(0, 10)
  const previousStart = new Date(start.getTime() - span).toISOString().slice(0, 10)
  const ordered = checkins
    .filter(({ date }) => date >= previousStart && date <= today)
    .sort((first, second) => first.date.localeCompare(second.date))

  return {
    current: ordered.filter(({ date }) => date >= currentStart),
    previous: ordered.filter(({ date }) => date < currentStart),
  }
}
