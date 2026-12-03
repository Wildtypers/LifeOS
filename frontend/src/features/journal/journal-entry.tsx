'use client'

import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Rating } from '@/components/ui/rating'
import { type CheckinReadings, useCheckins } from '@/features/checkins/checkin-store'
import { saveJournalNote, useJournal } from './journal-store'

function JournalNote({ today }: { today: string }) {
  const { notes } = useJournal()
  const [selectedDate, setSelectedDate] = useState<string>()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{ date: string; message: string; error?: boolean }>()
  const date = selectedDate ?? today
  const saved = notes[date] ?? ''
  const draft = drafts[date] ?? saved
  const changed = draft.trim() ? draft !== saved : Boolean(saved)
  const activeFeedback = feedback?.date === date ? feedback : undefined
  const status = activeFeedback?.message ?? (changed ? 'Unsaved changes' : saved ? 'Saved entry' : '')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!date || !changed) return

    if (!saveJournalNote(date, draft)) {
      setFeedback({ date, message: 'The entry could not be saved in this browser.', error: true })
      return
    }

    setDrafts((current) => {
      const next = { ...current }
      delete next[date]
      return next
    })
    setFeedback({ date, message: draft.trim() ? 'Entry saved.' : 'Entry cleared.' })
  }

  return (
    <Card>
      <form onSubmit={submit} aria-labelledby="journal-entry-heading">
        <div className="card-head flex-wrap">
          <h2 id="journal-entry-heading">Journal entry</h2>
          <label className="form-field mt-0!">
            Entry date
            <input
              type="date"
              value={date}
              disabled={!today}
              onChange={(event) => setSelectedDate(event.currentTarget.value || undefined)}
            />
          </label>
        </div>
        <textarea
          id="journal-note"
          aria-labelledby="journal-entry-heading"
          className="resize-y!"
          value={draft}
          disabled={!today}
          onChange={(event) => {
            const text = event.currentTarget.value
            setDrafts((current) => ({ ...current, [date]: text }))
            setFeedback(undefined)
          }}
          placeholder="What stood out about your day?"
        />
        <div className="capture-actions gap-3">
          <p className={activeFeedback?.error ? 'negative text-xs' : 'text-xs text-[var(--secondary)]'} role={activeFeedback?.error ? 'alert' : 'status'}>{status}</p>
          <Button primary type="submit" disabled={!date || !changed}>Save entry</Button>
        </div>
      </form>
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
      <JournalNote today={today}/>
    </div>
  )
}
