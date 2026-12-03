'use client'

import { createBrowserStore } from '@/features/workspace/browser-store'

import { activityTypes } from './mock-data'

export type ActivityType = (typeof activityTypes)[number]['label']

type ActivityInput = {
  date: string
  type: ActivityType
  title: string
  duration: string
  startTime: string
  domain: string
  notes: string
}

type JournalActivity = ActivityInput & { id: string }
type JournalData = { notes: Record<string, string>; activities: JournalActivity[] }

const emptyJournal: JournalData = { notes: {}, activities: [] }
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isActivityInput(value: Record<string, unknown>): value is Record<string, unknown> & ActivityInput {
  return isValidDate(value.date)
    && activityTypes.some(({ label }) => label === value.type)
    && typeof value.title === 'string' && value.title.trim() !== ''
    && typeof value.duration === 'string'
    && typeof value.startTime === 'string' && (!value.startTime || timePattern.test(value.startTime))
    && typeof value.domain === 'string'
    && typeof value.notes === 'string'
}

function parseJournal(value: unknown): JournalData {
  if (!isRecord(value)) return emptyJournal

  const notes: Record<string, string> = {}
  if (isRecord(value.notes)) {
    for (const [date, text] of Object.entries(value.notes)) {
      if (isValidDate(date) && typeof text === 'string' && text.trim()) notes[date] = text
    }
  }

  const activities: JournalActivity[] = []
  if (Array.isArray(value.activities)) {
    for (const item of value.activities as unknown[]) {
      if (isRecord(item) && typeof item.id === 'string' && isActivityInput(item)) {
        activities.push(item as JournalActivity)
      }
    }
  }

  return { notes, activities }
}

const store = createBrowserStore('lifeos.journal.v1', emptyJournal, parseJournal)

export const useJournal = store.useValue

export function saveJournalNote(date: string, text: string) {
  if (!isValidDate(date)) return false

  return store.update((current) => {
    const notes = { ...current.notes }
    if (text.trim()) notes[date] = text
    else delete notes[date]
    return { ...current, notes }
  })
}

export function addJournalActivity(activity: ActivityInput) {
  if (!isActivityInput(activity)) return false

  return store.update((current) => {
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
    return { ...current, activities: [{ id, ...activity }, ...current.activities] }
  })
}
