'use client'

import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Rating } from '@/components/ui/rating'
import { type CheckinReadings, useCheckins } from '@/features/checkins/checkin-store'
import { extractedActivities } from './mock-data'

function QuickCapture() {
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState(false)

  return (
    <Card>
      <div className="card-head">
        <div>
          <span className="kicker">QUICK CAPTURE</span>
          <h2>Tell LifeOS about your day</h2>
        </div>
        <span className="simulated">SIMULATED AI</span>
      </div>
      <textarea
        aria-label="Tell LifeOS about your day"
        value={text}
        onChange={event => setText(event.target.value)}
        placeholder="I slept 8 hours last night, studied for 4 hours, went to the gym..."
      />
      <div className="capture-actions">
        <span>Use natural language. You’ll review everything first.</span>
        <Button primary onClick={() => setParsed(true)}><Icon name="sparkles"/> Extract activities</Button>
      </div>
      {parsed && (
        <div className="parsed">
          <div className="parsed-head">
            <b>Review extracted details</b>
            <button type="button" aria-label="Close extracted details" onClick={() => setParsed(false)}>
              <Icon name="x"/>
            </button>
          </div>
          {extractedActivities.map(({ label, value, icon }) => (
            <div className="parsed-row" key={label}>
              <span><Icon name={icon}/>{label}</span>
              <input aria-label={label} defaultValue={value}/>
              <button type="button" aria-label={`Remove ${label}`}><Icon name="x" size={14}/></button>
            </div>
          ))}
          <Button primary className="full">Approve and add to journal</Button>
        </div>
      )}
    </Card>
  )
}

type CheckinDraft = Pick<CheckinReadings, 'mood' | 'energy' | 'stress'> & {
  sleepHours?: string
  focusedWorkHours?: string
}

function JournalCheckin({ readings, saveCheckin, ready }: {
  readings: CheckinReadings | undefined
  saveCheckin: (readings: CheckinReadings) => boolean
  ready: boolean
}) {
  const [draft, setDraft] = useState<CheckinDraft>({})
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mood = draft.mood ?? readings?.mood
  const energy = draft.energy ?? readings?.energy
  const stress = draft.stress ?? readings?.stress
  const sleepHours = draft.sleepHours ?? readings?.sleepHours ?? ''
  const focusedWorkHours = draft.focusedWorkHours ?? readings?.focusedWorkHours ?? ''
  const complete = [mood, energy, stress, sleepHours, focusedWorkHours]
    .filter(value => value !== undefined && value !== '').length

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  function updateDraft<K extends keyof CheckinDraft>(field: K, value: CheckinDraft[K]) {
    setDraft(current => ({ ...current, [field]: value }))
    setError('')
  }

  function submitCheckin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearTimeout(toastTimer.current)
    setSaved(false)

    const { sleepHours, focusedWorkHours, ...ratings } = draft
    const updates: CheckinReadings = { ...ratings }
    if (sleepHours) updates.sleepHours = Number(sleepHours)
    if (focusedWorkHours) updates.focusedWorkHours = Number(focusedWorkHours)

    if (Object.keys(updates).length === 0) {
      setError('Add or change a reading before saving.')
      return
    }
    if (!saveCheckin(updates)) {
      setError('Your check-in could not be saved in this browser.')
      return
    }

    setDraft({})
    setError('')
    setSaved(true)
    toastTimer.current = setTimeout(() => setSaved(false), 2500)
  }

  return (
    <>
      {saved && <div className="success-toast" role="status"><Icon name="check"/> Check-in saved.</div>}
      <Card>
        <form onSubmit={submitCheckin}>
          <div className="card-head">
            <div>
              <span className="kicker">DAILY CHECK-IN</span>
              <h2>How are you today?</h2>
            </div>
            <span className="score-chip"><i/> {complete} of 5 complete</span>
          </div>
          <Rating label="Mood" value={mood} set={value => updateDraft('mood', value)}/>
          <Rating label="Energy" value={energy} set={value => updateDraft('energy', value)}/>
          <Rating label="Stress" value={stress} set={value => updateDraft('stress', value)}/>
          <div className="input-row">
            <label>
              Sleep duration (hours)
              <input type="number" min="0" max="24" step="any" value={sleepHours} onChange={event => updateDraft('sleepHours', event.target.value)}/>
            </label>
            <label>
              Focused work (hours)
              <input type="number" min="0" max="24" step="any" value={focusedWorkHours} onChange={event => updateDraft('focusedWorkHours', event.target.value)}/>
            </label>
          </div>
          {error && <p className="negative" role="alert">{error}</p>}
          <Button primary type="submit" className="full" disabled={!ready}>Save check-in</Button>
        </form>
      </Card>
    </>
  )
}

export function JournalEntry() {
  const { today, todayCheckin, saveCheckin } = useCheckins()

  return (
    <div className="journal-grid">
      <JournalCheckin key={today} readings={todayCheckin} saveCheckin={saveCheckin} ready={Boolean(today)}/>
      <QuickCapture/>
    </div>
  )
}
