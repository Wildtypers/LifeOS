'use client'

import { useMemo } from 'react'

import { saveTrackerDay, useDailyTracker } from '@/features/daily-tracker/tracker-store'

import { getLocalDate } from './checkin-period'
import { checkinFields, isCheckinReading, type Checkin, type CheckinReadings } from './legacy-checkins'

export type { Checkin, CheckinReadings } from './legacy-checkins'

function saveCheckin(values: CheckinReadings) {
  const changes: Record<string, number> = {}
  for (const field of checkinFields) {
    const value = values[field.key]
    if (isCheckinReading(field, value)) {
      changes[field.id] = field.kind === 'rating' ? Math.round(value) : value
    }
  }
  return Object.keys(changes).length > 0 && saveTrackerDay(getLocalDate(), changes)
}

export function useCheckins() {
  const { days, today } = useDailyTracker()
  const checkins = useMemo(() => {
    const entries: Checkin[] = []
    for (const [date, day] of Object.entries(days)) {
      const readings: CheckinReadings = {}
      for (const field of checkinFields) {
        const value = day[field.id]
        if (isCheckinReading(field, value)) readings[field.key] = value
      }
      if (Object.keys(readings).length) entries.push({ date, ...readings })
    }
    return entries
  }, [days])

  return { checkins, today, todayCheckin: checkins.find((checkin) => checkin.date === today), saveCheckin }
}
