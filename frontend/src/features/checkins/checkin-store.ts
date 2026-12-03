'use client'

import { useSyncExternalStore } from 'react'

import { createBrowserStore } from '@/features/workspace/browser-store'
import { getDemoCheckins } from '@/features/workspace/demo-data'

import { getLocalDate } from './checkin-period'

export type CheckinReadings = {
  mood?: number
  energy?: number
  stress?: number
  sleepHours?: number
  focusedWorkHours?: number
}

export type Checkin = CheckinReadings & { date: string }

const limits = {
  mood: [1, 10],
  energy: [1, 10],
  stress: [1, 10],
  sleepHours: [0, 24],
  focusedWorkHours: [0, 24],
} as const satisfies Record<keyof CheckinReadings, readonly [number, number]>
const readingKeys = Object.keys(limits) as (keyof CheckinReadings)[]

function validReadings(record: object) {
  const values = record as Partial<Record<keyof CheckinReadings, unknown>>
  const readings: CheckinReadings = {}

  for (const key of readingKeys) {
    const value = values[key]
    const [min, max] = limits[key]
    if (typeof value === 'number' && value >= min && value <= max) {
      readings[key] = value
    }
  }

  return readings
}

function parseCheckins(stored: unknown): Checkin[] {
  if (!Array.isArray(stored)) return []

  const checkins = new Map<string, Checkin>()
  for (const record of stored as unknown[]) {
    if (!record || typeof record !== 'object' || !('date' in record)) continue
    if (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) continue
    const date = new Date(`${record.date}T00:00:00Z`)
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== record.date) continue

    const readings = validReadings(record)
    if (Object.keys(readings).length) {
      checkins.set(record.date, { ...checkins.get(record.date), date: record.date, ...readings })
    }
  }
  return [...checkins.values()]
}

const storedCheckins = createBrowserStore<readonly Checkin[]>(
  'lifeos.checkins.v1', [], parseCheckins, () => getDemoCheckins(getLocalDate()),
)

function subscribeToDate(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000)
  window.addEventListener('focus', onChange)
  return () => {
    window.clearInterval(interval)
    window.removeEventListener('focus', onChange)
  }
}

function saveCheckin(values: CheckinReadings) {
  const readings = validReadings(values)
  if (!Object.keys(readings).length) return false

  const date = getLocalDate()
  return storedCheckins.update((checkins) => {
    const existing = checkins.find((checkin) => checkin.date === date)
    if (!existing) return [...checkins, { date, ...readings }]

    return checkins.map((checkin) => checkin === existing ? { ...checkin, ...readings } : checkin)
  })
}

export function useCheckins() {
  const checkins = storedCheckins.useValue()
  const today = useSyncExternalStore(subscribeToDate, getLocalDate, () => '')
  const todayCheckin = checkins.find((checkin) => checkin.date === today)

  return { checkins, today, todayCheckin, saveCheckin }
}
