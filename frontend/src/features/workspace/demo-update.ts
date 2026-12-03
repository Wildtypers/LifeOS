'use client'

import { useCheckins, type CheckinReadings } from '@/features/checkins/checkin-store'
import { updateGoalProgress, useGoals } from '@/features/goals/goal-store'

import { getDemoMode } from './demo-mode'

export type DemoUpdateResult = {
  checkin: 'updated' | 'failed'
  goal: 'updated' | 'unavailable' | 'failed'
}

const simulatedReadings = [
  { mood: 5, energy: 4, stress: 8, sleepHours: 5.8, focusedWorkHours: 1.5 },
  { mood: 7, energy: 7, stress: 5, sleepHours: 7.1, focusedWorkHours: 3.25 },
  { mood: 9, energy: 10, stress: 2, sleepHours: 8.6, focusedWorkHours: 5.25 },
] as const satisfies readonly Required<CheckinReadings>[]

export function useDemoUpdate(): () => DemoUpdateResult | null {
  const { todayCheckin, saveCheckin } = useCheckins()
  const goals = useGoals()

  return () => {
    if (!getDemoMode()) return null

    const current = simulatedReadings.findIndex(({ energy }) => energy === todayCheckin?.energy)
    const next = simulatedReadings[(current + 1) % simulatedReadings.length]
    const checkin = saveCheckin(next) ? 'updated' : 'failed'

    const sample = goals.find(({ id, progress }) => id.startsWith('demo-') && progress < 100)
    if (!sample) return { checkin, goal: 'unavailable' }

    const advanced = getDemoMode() && updateGoalProgress(sample.id, Math.min(sample.progress + 15, 100))
    return { checkin, goal: advanced ? 'updated' : 'failed' }
  }
}
