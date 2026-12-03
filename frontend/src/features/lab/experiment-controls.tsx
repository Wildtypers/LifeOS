'use client'

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { getLocalDate } from '@/features/checkins/checkin-period'

import { designs, formatExperimentSchedule, launchExperiment, validExperimentSchedule, type ExperimentPlan } from './experiment-store'

const steps = [
  'Research question',
  'Form your hypothesis',
  'Experimental design',
  'Choose a metric',
  'Duration & schedule',
  'Review experiment',
]

export type ExperimentPrefill = Partial<Pick<ExperimentPlan, 'question' | 'hypothesis' | 'design' | 'metric'>>

export function ExperimentPlanDetails({ plan }: { plan: ExperimentPlan }) {
  return (
    <dl className="lab-plan-details">
      <div><dt>Hypothesis</dt><dd>{plan.hypothesis}</dd></div>
      <div><dt>Design</dt><dd>{plan.design}</dd></div>
      <div><dt>Metric</dt><dd>{plan.metric}</dd></div>
      <div><dt>Schedule</dt><dd>{formatExperimentSchedule(plan)}</dd></div>
    </dl>
  )
}

export function ExperimentWizard({ initial, close, onLaunch }: {
  initial: ExperimentPrefill
  close: () => void
  onLaunch: () => void
}) {
  const [step, setStep] = useState(0)
  const [question, setQuestion] = useState(initial.question ?? '')
  const [hypothesis, setHypothesis] = useState(initial.hypothesis ?? '')
  const [design, setDesign] = useState<ExperimentPlan['design']>(initial.design ?? designs[0])
  const [metric, setMetric] = useState(initial.metric ?? '')
  const [startsOn, setStartsOn] = useState('')
  const [duration, setDuration] = useState('14')
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const lastStep = step === steps.length - 1
  const plan: ExperimentPlan = { question, hypothesis, design, metric, startsOn, durationDays: Number(duration) }

  useEffect(() => {
    const opener = document.activeElement
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  useEffect(() => heading.current?.focus(), [step])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 0 && !question.trim()) return setError('Enter a research question.')
    if (step === 1 && !hypothesis.trim()) return setError('Enter what you expect to happen.')
    if (step === 3 && !metric.trim()) return setError('Enter what you will measure.')
    if (step === 4 && !validExperimentSchedule(startsOn, plan.durationDays)) {
      setError('Choose a valid start date and a duration of at least one whole day.')
      return
    }
    if (lastStep) {
      if (!launchExperiment(plan)) {
        setError('The experiment could not be saved in this browser.')
        return
      }
      onLaunch()
      return
    }
    if (step === 3 && !startsOn) setStartsOn(getLocalDate())
    setError('')
    setStep(step + 1)
  }

  function onDialogKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key !== 'Tab') return

    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, textarea, input')
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  return (
    <div className="lab-wizard-dialog" onKeyDown={onDialogKey}>
      <Modal close={close} label="New experiment">
        <form className="wizard lab-wizard" onSubmit={submit}>
          <div className="wizard-progress">
            <span>NEW EXPERIMENT</span>
            <b>Step {step + 1} of {steps.length}</b>
            <div aria-hidden="true"><i style={{ width: `${(step + 1) / steps.length * 100}%` }} /></div>
          </div>
          <h2 ref={heading} tabIndex={-1}>{steps[step]}</h2>
          {step === 0 && (
            <label className="form-field lab-field">
              Research question
              <textarea required value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Does studying in the morning improve my recall?" />
            </label>
          )}
          {step === 1 && (
            <label className="form-field lab-field">
              Hypothesis
              <textarea required value={hypothesis} onChange={(event) => setHypothesis(event.target.value)} placeholder="I expect to score higher on quizzes after morning study sessions." />
            </label>
          )}
          {step === 2 && (
            <div className="option-list" role="group" aria-label="Experimental design">
              {designs.map((option) => (
                <button key={option} type="button" aria-pressed={design === option} className={design === option ? 'selected' : ''} onClick={() => setDesign(option)}>
                  <i aria-hidden="true" />{option}
                </button>
              ))}
            </div>
          )}
          {step === 3 && (
            <label className="form-field lab-field">
              Metric
              <input required value={metric} onChange={(event) => setMetric(event.target.value)} placeholder="Quiz score (%)" />
            </label>
          )}
          {step === 4 && (
            <div className="lab-schedule-fields">
              <label className="form-field lab-field">
                Start date
                <input required type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
              </label>
              <label className="form-field lab-field">
                Duration (days)
                <input required type="number" min="1" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} />
              </label>
            </div>
          )}
          {lastStep && (
            <div className="lab-review">
              <h3>{question.trim()}</h3>
              <ExperimentPlanDetails plan={plan} />
            </div>
          )}
          {error && <p className="lab-error" role="alert">{error}</p>}
          <div className="wizard-actions">
            <Button onClick={() => {
              if (step === 0) close()
              else {
                setError('')
                setStep(step - 1)
              }
            }}>{step === 0 ? 'Cancel' : 'Back'}</Button>
            <Button primary type="submit">{lastStep ? 'Launch experiment' : 'Continue'} <Icon name="arrow" /></Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
