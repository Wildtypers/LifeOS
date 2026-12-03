'use client'

import { createBrowserStore } from '@/features/workspace/browser-store'

export const designs = ['Baseline vs. intervention', 'Alternating conditions', 'Before-and-after comparison'] as const
export type ExperimentDesign = typeof designs[number]
export type ExperimentStatus = 'active' | 'completed' | 'archived'

export type ExperimentPlan = {
  question: string
  hypothesis: string
  design: ExperimentDesign
  metric: string
  startsOn: string
  durationDays: number
}

export type Experiment = ExperimentPlan & { id: string; status: ExperimentStatus }

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })

function experimentEnd(startsOn: string, durationDays: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || !Number.isSafeInteger(durationDays) || durationDays < 1) return null
  const start = new Date(`${startsOn}T00:00:00Z`)
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== startsOn) return null

  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + durationDays - 1)
  return Number.isFinite(end.getTime()) && end.getUTCFullYear() <= 9999 ? end : null
}

export function validExperimentSchedule(startsOn: string, durationDays: number) {
  return experimentEnd(startsOn, durationDays) !== null
}

export function formatExperimentSchedule({ startsOn, durationDays }: ExperimentPlan) {
  const end = experimentEnd(startsOn, durationDays)
  if (!end) return ''
  const start = dateFormat.format(new Date(`${startsOn}T00:00:00Z`))
  const dates = durationDays === 1 ? start : `${start} – ${dateFormat.format(end)}`
  return `${dates} · ${durationDays} ${durationDays === 1 ? 'day' : 'days'}`
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim())
}

function isExperiment(value: unknown): value is Experiment {
  if (!value || typeof value !== 'object') return false
  const experiment = value as Partial<Experiment>
  return hasText(experiment.id) && hasText(experiment.question) && hasText(experiment.hypothesis)
    && hasText(experiment.metric) && designs.some((design) => design === experiment.design)
    && typeof experiment.startsOn === 'string' && typeof experiment.durationDays === 'number'
    && validExperimentSchedule(experiment.startsOn, experiment.durationDays)
    && (experiment.status === 'active' || experiment.status === 'completed' || experiment.status === 'archived')
}

const storedExperiments = createBrowserStore<readonly Experiment[]>(
  'lifeos.lab.experiments.v1', [], (value) => Array.isArray(value) ? value.filter(isExperiment) : [],
)

export const useExperiments = storedExperiments.useValue

export function launchExperiment(plan: ExperimentPlan) {
  if (![plan.question, plan.hypothesis, plan.metric].every(hasText)
    || !designs.includes(plan.design) || !validExperimentSchedule(plan.startsOn, plan.durationDays)) return false

  return storedExperiments.update((experiments) => {
    const id = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : crypto.getRandomValues(new Uint32Array(4)).join('-')
    const experiment: Experiment = {
      ...plan, id, status: 'active',
      question: plan.question.trim(), hypothesis: plan.hypothesis.trim(), metric: plan.metric.trim(),
    }
    return [experiment, ...experiments]
  })
}

export function setExperimentStatus(id: string, status: ExperimentStatus) {
  let found = false
  const saved = storedExperiments.update((experiments) => experiments.map((experiment) => {
    if (experiment.id !== id) return experiment
    found = true
    return { ...experiment, status }
  }))
  return found && saved
}
