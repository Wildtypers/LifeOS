import type { IconName } from '@/components/ui/icon'
import type { Checkin, CheckinReadings } from '@/features/checkins/checkin-store'

import { lifeDomains, type LifeDomainKey } from './life-domains'

export type LifeMapReading = {
  label: string
  average: number
  unit: 'rating' | 'hours'
  days: number
}

export type LifeDomainProfile = {
  name: string
  color: string
  icon: IconName
  value: number | null
  prev: number | null
  readings: LifeMapReading[]
}

type DomainMetric = Pick<LifeMapReading, 'label' | 'unit'> & {
  key: keyof CheckinReadings
  score?: (average: number) => number
}

const domainMetrics: Partial<Record<LifeDomainKey, readonly DomainMetric[]>> = {
  physical_health: [
    { key: 'energy', label: 'Energy', unit: 'rating', score: (average) => average * 10 },
    { key: 'sleepHours', label: 'Sleep', unit: 'hours' },
  ],
  career: [{ key: 'focusedWorkHours', label: 'Focused work', unit: 'hours' }],
  mental_wellbeing: [
    { key: 'mood', label: 'Mood', unit: 'rating', score: (average) => average * 10 },
    { key: 'stress', label: 'Stress', unit: 'rating', score: (average) => (11 - average) * 10 },
  ],
}

function summarizeDomain(checkins: readonly Checkin[], metrics: readonly DomainMetric[]) {
  const readings: LifeMapReading[] = []
  const scores: number[] = []

  for (const metric of metrics) {
    let total = 0
    let days = 0
    for (const checkin of checkins) {
      const value = checkin[metric.key]
      if (value === undefined) continue

      total += value
      days += 1
    }

    if (!days) continue
    const average = total / days
    readings.push({ label: metric.label, unit: metric.unit, average, days })
    if (metric.score) scores.push(metric.score(average))
  }

  const totalScore = scores.reduce((total, score) => total + score, 0)
  const value = scores.length ? Math.round(totalScore / scores.length) : null
  return { value, readings }
}

export function buildLifeProfile(current: readonly Checkin[], previous: readonly Checkin[]) {
  const domains: LifeDomainProfile[] = lifeDomains.map(({ key, name, color, icon }) => {
    const metrics = domainMetrics[key] ?? []
    const { value, readings } = summarizeDomain(current, metrics)
    const { value: prev } = summarizeDomain(previous, metrics)
    return { name, color, icon, value, prev, readings }
  })

  return { domains, scoredCount: domains.filter(({ value }) => value !== null).length }
}
