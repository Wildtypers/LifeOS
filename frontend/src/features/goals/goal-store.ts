'use client'

import { getLocalDate } from '@/features/checkins/checkin-period'
import { lifeDomains, type LifeDomainKey } from '@/features/life-map/life-domains'
import { createBrowserStore } from '@/features/workspace/browser-store'
import { getDemoGoals } from '@/features/workspace/demo-data'

export type Goal = {
  id: string
  title: string
  domainKey: LifeDomainKey
  targetDate: string | null
  progress: number
}

type GoalInput = Pick<Goal, 'title' | 'domainKey' | 'targetDate'>

const domainByKey = Object.fromEntries(lifeDomains.map((domain) => [domain.key, domain])) as
  Record<LifeDomainKey, (typeof lifeDomains)[number]>
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function getGoalDomain(key: LifeDomainKey) {
  return domainByKey[key]
}

export function formatGoalDate(date: string) {
  return dateFormat.format(new Date(date))
}

function isDomainKey(value: unknown): value is LifeDomainKey {
  return typeof value === 'string' && Object.hasOwn(domainByKey, value)
}

function isTargetDate(value: unknown): value is string | null {
  if (value === null) return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isProgress(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}

function isGoal(value: unknown): value is Goal {
  if (!value || typeof value !== 'object') return false

  const goal = value as Partial<Goal>
  return typeof goal.id === 'string' && goal.id !== ''
    && typeof goal.title === 'string' && goal.title.trim() !== ''
    && isDomainKey(goal.domainKey)
    && isTargetDate(goal.targetDate)
    && isProgress(goal.progress)
}

const storedGoals = createBrowserStore<readonly Goal[]>(
  'lifeos.goals.v1',
  [],
  (stored) => Array.isArray(stored) ? stored.filter(isGoal) : [],
  () => getDemoGoals(getLocalDate()),
)

export const useGoals = storedGoals.useValue

export function addGoal({ title, domainKey, targetDate }: GoalInput) {
  const name = title.trim()
  if (!name || !isDomainKey(domainKey) || !isTargetDate(targetDate)) return false

  return storedGoals.update((goals) => {
    const id = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : crypto.getRandomValues(new Uint32Array(4)).join('-')
    return [{ id, title: name, domainKey, targetDate, progress: 0 }, ...goals]
  })
}

export function updateGoalProgress(id: string, progress: number) {
  if (!isProgress(progress)) return false

  let found = false
  const saved = storedGoals.update((goals) => {
    const goal = goals.find((entry) => entry.id === id)
    if (!goal) return goals

    found = true
    if (goal.progress === progress) return goals
    return goals.map((entry) => entry === goal ? { ...entry, progress } : entry)
  })
  return saved && found
}
