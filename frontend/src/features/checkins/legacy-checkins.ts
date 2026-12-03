'use client'

import { createBrowserStore } from '@/features/workspace/browser-store'
import { getDemoCheckins } from '@/features/workspace/demo-data'

import { getLocalDate } from './checkin-period'

export const checkinFields = [
  { key: 'mood', id: 'daily-rating', label: 'Daily rating', kind: 'rating', min: 1, max: 10 },
  { key: 'energy', id: 'energy', label: 'Energy', kind: 'number', min: 1, max: 10 },
  { key: 'stress', id: 'stress', label: 'Stress', kind: 'number', min: 1, max: 10 },
  { key: 'sleepHours', id: 'sleep-hours', label: 'Sleep (hours)', kind: 'number', min: 0, max: 24 },
  { key: 'focusedWorkHours', id: 'focused-work-hours', label: 'Focused work (hours)', kind: 'number', min: 0, max: 24 },
] as const

type CheckinField = (typeof checkinFields)[number]

export type CheckinReadings = Partial<Record<CheckinField['key'], number>>
export type Checkin = CheckinReadings & { date: string }

export function isCheckinReading(field: CheckinField, value: unknown): value is number {
  return typeof value === 'number' && value >= field.min && value <= field.max
}

function parseCheckins(stored: unknown): Checkin[] {
  if (!Array.isArray(stored)) return []

  const checkins = new Map<string, Checkin>()
  for (const record of stored as unknown[]) {
    if (!record || typeof record !== 'object' || !('date' in record)) continue
    if (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) continue
    const date = new Date(`${record.date}T00:00:00Z`)
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== record.date) continue

    const readings: CheckinReadings = {}
    for (const field of checkinFields) {
      const value = (record as Record<string, unknown>)[field.key]
      if (isCheckinReading(field, value)) readings[field.key] = value
    }
    if (Object.keys(readings).length) {
      checkins.set(record.date, { ...checkins.get(record.date), date: record.date, ...readings })
    }
  }
  return [...checkins.values()]
}

const legacyCheckins = createBrowserStore<readonly Checkin[]>(
  'lifeos.checkins.v1', [], parseCheckins, () => getDemoCheckins(getLocalDate()),
)

export const useLegacyCheckins = legacyCheckins.useValue
