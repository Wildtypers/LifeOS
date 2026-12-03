'use client'

import { useMemo, useSyncExternalStore } from 'react'

import { getLocalDate } from '@/features/checkins/checkin-period'
import { checkinFields, isCheckinReading, type Checkin, useLegacyCheckins } from '@/features/checkins/legacy-checkins'
import { createBrowserStore } from '@/features/workspace/browser-store'

export type TrackerKind = 'rating' | 'time' | 'checkbox' | 'number'
export type TrackerValue = number | string | boolean
export type TrackerItem = { id: string; label: string; kind: TrackerKind; hidden?: boolean }

type DayReadings = Record<string, TrackerValue>
type TrackerDays = Readonly<Record<string, Readonly<DayReadings>>>
type SavedDay = Record<string, TrackerValue | null>
type TrackerState = { customItems: TrackerItem[]; overrides: Record<string, SavedDay> }

const [dailyRating, ...additionalCheckinItems] = checkinFields
const defaultItems: readonly TrackerItem[] = [
  dailyRating,
  { id: 'homework-start', label: 'Homework start time', kind: 'time' },
  { id: 'bedtime', label: 'Bedtime', kind: 'time' },
  { id: 'exercise', label: 'Exercise', kind: 'checkbox' },
]

const availableItems = [...defaultItems, ...additionalCheckinItems]
const emptyState: TrackerState = { customItems: [], overrides: {} }
const kinds: readonly TrackerKind[] = ['rating', 'time', 'checkbox', 'number']

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isKind(value: unknown): value is TrackerKind {
  return kinds.some((kind) => kind === value)
}

function readCustomItem(value: unknown): TrackerItem[] {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.startsWith('custom-')
    || typeof value.label !== 'string' || !value.label.trim() || !isKind(value.kind)) return []

  const { id, label, kind, hidden } = value
  return [{ id, label, kind, hidden: typeof hidden === 'boolean' ? hidden : undefined }]
}

function isReading(value: unknown, kind: TrackerKind): value is TrackerValue {
  switch (kind) {
    case 'rating':
      return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10
    case 'time':
      return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    case 'checkbox':
      return typeof value === 'boolean'
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
  }
}

function parseTracker(stored: unknown): TrackerState {
  if (!isRecord(stored)) return emptyState

  const customItems = Array.isArray(stored.customItems) ? stored.customItems.flatMap(readCustomItem) : []
  const itemKinds = new Map([...availableItems, ...customItems].map(({ id, kind }) => [id, kind]))
  const overrides: TrackerState['overrides'] = {}

  if (isRecord(stored.overrides)) {
    for (const [date, storedDay] of Object.entries(stored.overrides)) {
      if (!isDate(date) || !isRecord(storedDay)) continue

      const day: SavedDay = {}
      for (const [id, value] of Object.entries(storedDay)) {
        const kind = itemKinds.get(id)
        if (kind && (value === null || isReading(value, kind))) day[id] = value
      }
      if (Object.keys(day).length) overrides[date] = day
    }
  }

  return { customItems, overrides }
}

function demoTracker(): TrackerState {
  const sample: readonly [string | null, string, boolean][] = [
    ['19:30', '00:20', false],
    ['16:45', '22:50', true],
    ['17:25', '23:25', false],
    ['16:30', '22:40', true],
    [null, '23:10', true],
    [null, '23:55', false],
    ['19:05', '00:30', false],
    ['17:10', '23:00', true],
    ['20:00', '01:05', false],
    ['18:10', '23:35', true],
    ['16:50', '22:45', true],
    [null, '23:20', true],
    [null, '23:45', false],
    ['17:30', '23:05', true],
  ]
  const end = new Date(`${getLocalDate()}T00:00:00Z`)
  const overrides: TrackerState['overrides'] = {}

  sample.forEach(([homework, bedtime, exercise], index) => {
    const day = new Date(end)
    day.setUTCDate(day.getUTCDate() - sample.length + index)
    overrides[day.toISOString().slice(0, 10)] = {
      'homework-start': homework,
      bedtime,
      exercise,
    }
  })

  return { customItems: [], overrides }
}

const tracker = createBrowserStore('lifeos.daily-tracker.v1', emptyState, parseTracker, demoTracker)

function trackerView({ customItems, overrides }: TrackerState, previousCheckins: readonly Checkin[]) {
  const days: Record<string, DayReadings> = {}
  const visibleCheckinIds = new Set<string>()

  for (const checkin of previousCheckins) {
    const day: DayReadings = {}
    for (const { key, id } of checkinFields) {
      const value = checkin[key]
      if (value !== undefined) {
        day[id] = value
        visibleCheckinIds.add(id)
      }
    }
    if (Object.keys(day).length) days[checkin.date] = day
  }

  for (const [date, changes] of Object.entries(overrides)) {
    const day = days[date] ?? {}
    // A stored null clears the value even if the old check-in still has it.
    for (const [id, value] of Object.entries(changes)) {
      if (value === null) delete day[id]
      else day[id] = value
    }
    for (const { id } of additionalCheckinItems) {
      if (Object.hasOwn(day, id)) visibleCheckinIds.add(id)
    }
    if (Object.keys(day).length) days[date] = day
    else delete days[date]
  }

  const items = [...defaultItems, ...additionalCheckinItems.filter(({ id }) => visibleCheckinIds.has(id)), ...customItems]
  return { days, items }
}

function subscribeToDate(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000)
  window.addEventListener('focus', onChange)
  return () => {
    window.clearInterval(interval)
    window.removeEventListener('focus', onChange)
  }
}

export function useDailyTracker(): { items: readonly TrackerItem[]; days: TrackerDays; today: string } {
  const stored = tracker.useValue()
  const previousCheckins = useLegacyCheckins()
  const today = useSyncExternalStore(subscribeToDate, getLocalDate, () => '')
  const view = useMemo(() => trackerView(stored, previousCheckins), [stored, previousCheckins])
  return { ...view, today }
}

export function saveTrackerDay(date: string, changes: Record<string, TrackerValue | null>) {
  if (!isDate(date)) return false

  let valid = true
  const saved = tracker.update((current) => {
    const itemKinds = new Map([...availableItems, ...current.customItems].map(({ id, kind }) => [id, kind]))
    for (const [id, value] of Object.entries(changes)) {
      const kind = itemKinds.get(id)
      const field = checkinFields.find((entry) => entry.id === id)
      if (!kind || (value !== null && (!isReading(value, kind) || (field && !isCheckinReading(field, value))))) {
        valid = false
        return current
      }
    }

    const existing = current.overrides[date] ?? {}
    if (Object.entries(changes).every(([id, value]) => existing[id] === value)) return current
    const overrides = { ...current.overrides, [date]: { ...existing, ...changes } }
    return { ...current, overrides }
  })
  return saved && valid
}

export function addTrackerItem(label: string, kind: TrackerKind) {
  const name = label.trim()
  if (!name || !isKind(kind)) return false

  return tracker.update((current) => {
    const unique = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : crypto.getRandomValues(new Uint32Array(4)).join('-')
    const item = { id: `custom-${unique}`, label: name, kind }
    return { ...current, customItems: [...current.customItems, item] }
  })
}

export function setTrackerItemHidden(id: string, hidden: boolean) {
  let found = false
  const saved = tracker.update((current) => {
    const item = current.customItems.find((entry) => entry.id === id)
    if (!item) return current
    found = true
    if ((item.hidden ?? false) === hidden) return current

    const customItems = current.customItems.map((entry) => entry === item ? { ...entry, hidden } : entry)
    return { ...current, customItems }
  })
  return saved && found
}
