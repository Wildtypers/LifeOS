import type { Checkin, CheckinReadings } from '@/features/checkins/checkin-store'
import type { Goal } from '@/features/goals/goal-store'

const demoReadings: readonly CheckinReadings[] = [
  { mood: 6, energy: 6, stress: 6, sleepHours: 6.5, focusedWorkHours: 2.5 },
  { mood: 7, energy: 7, stress: 5, sleepHours: 7.2, focusedWorkHours: 3.5 },
  { mood: 5, energy: 5, stress: 7, sleepHours: 6.1, focusedWorkHours: 1.5 },
  { mood: 7, energy: 7, stress: 5, sleepHours: 7.4, focusedWorkHours: 3.25 },
  { mood: 8, energy: 7, stress: 4, sleepHours: 7.8, focusedWorkHours: 2 },
  { mood: 8, energy: 8, stress: 3, sleepHours: 8.2, focusedWorkHours: 0.5 },
  { mood: 6, energy: 7, stress: 6, sleepHours: 7, focusedWorkHours: 4 },
  { mood: 7, energy: 6, stress: 5, sleepHours: 6.8, focusedWorkHours: 2.75 },
  { mood: 7, energy: 8, stress: 5, sleepHours: 7.9, focusedWorkHours: 4.25 },
  { mood: 6, energy: 6, stress: 7, sleepHours: 6.6, focusedWorkHours: 2 },
  { mood: 8, energy: 8, stress: 4, sleepHours: 7.6, focusedWorkHours: 3.75 },
  { mood: 9, energy: 8, stress: 3, sleepHours: 8.5, focusedWorkHours: 0 },
  { mood: 7, energy: 7, stress: 4, sleepHours: 7.5, focusedWorkHours: 1.25 },
  { mood: 8, energy: 9, stress: 4, sleepHours: 8.1, focusedWorkHours: 4.5 },
  { mood: 7, energy: 7, stress: 5, sleepHours: 7.3, focusedWorkHours: 3.25 },
  { mood: 8, energy: 8, stress: 4, sleepHours: 8, focusedWorkHours: 3.5 },
]

function parseDay(today: string) {
  const date = new Date(`${today}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === today ? date : null
}

function shiftDay(date: Date, days: number) {
  const shifted = new Date(date)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

export function getDemoCheckins(today: string): readonly Checkin[] {
  const base = parseDay(today)
  if (!base) return []

  return demoReadings.map((readings, index) => ({
    date: shiftDay(base, index - demoReadings.length + 1),
    ...readings,
  }))
}

export function getDemoGoals(today: string): readonly Goal[] {
  const base = parseDay(today)
  if (!base) return []

  return [
    { id: 'demo-python-course', title: 'Finish a beginner Python course', domainKey: 'education', targetDate: shiftDay(base, 28), progress: 65 },
    { id: 'demo-outdoor-walks', title: 'Walk outdoors three times a week', domainKey: 'physical_health', targetDate: shiftDay(base, 18), progress: 45 },
    { id: 'demo-portfolio', title: 'Write two portfolio case studies', domainKey: 'career', targetDate: shiftDay(base, 45), progress: 30 },
    { id: 'demo-weekly-planning', title: 'Set up a weekly planning routine', domainKey: 'personal_growth', targetDate: shiftDay(base, -5), progress: 100 },
  ]
}

export const demoVision = {
  title: 'Make room for work, health, and friendships',
  description: 'Build a steady week with time for focused work, a few walks outdoors, and unhurried evenings with friends.',
}
