'use client'

import { type FormEvent, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { getLocalDate } from '@/features/checkins/checkin-period'
import { lifeDomains } from '@/features/life-map/life-domains'

import { addJournalActivity, type ActivityType } from './journal-store'
import { activityTypes } from './mock-data'

function LogActivityForm({ activity, close, onSave }: {
  activity: ActivityType
  close: () => void
  onSave: () => void
}) {
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const title = activity === 'Custom' ? field('title') : activity

    if (!title) {
      setError('Enter a name for this activity.')
      return
    }

    if (addJournalActivity({
      date: field('date'),
      type: activity,
      title,
      duration: field('duration'),
      startTime: field('startTime'),
      domain: field('domain'),
      notes: field('notes'),
    })) {
      onSave()
    } else {
      setError('The activity could not be saved in this browser.')
    }
  }

  return (
    <Modal close={close} label={`Log ${activity}`}>
      <form className="wizard" onSubmit={submit} onChange={() => setError('')} onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}>
        <h2>{activity === 'Custom' ? 'Custom activity' : activity}</h2>
        {activity === 'Custom' && (
          <label className="form-field">Activity name<input name="title" required autoFocus /></label>
        )}
        <div className="form-grid">
          <label className="form-field">Date<input name="date" type="date" defaultValue={getLocalDate()} required autoFocus={activity !== 'Custom'} /></label>
          <label className="form-field">Duration<input name="duration" placeholder="e.g. 45 minutes" /></label>
          <label className="form-field">Start time<input name="startTime" type="time" /></label>
          <label className="form-field">
            Life domain
            <select name="domain">
              <option value="">Choose a domain</option>
              {lifeDomains.map(({ key, name }) => <option key={key} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
        <label className="form-field">Notes<input name="notes" placeholder="Optional context" /></label>
        {error && <p className="negative mt-3" role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={close}>Cancel</Button>
          <Button primary type="submit">Add to journal</Button>
        </div>
      </form>
    </Modal>
  )
}

export function QuickLog() {
  const [activity, setActivity] = useState<ActivityType | null>(null)
  const [saved, setSaved] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setActivity(null)
    trigger.current?.focus()
  }

  return (
    <section id="journal-activities" aria-labelledby="journal-activities-heading" tabIndex={-1}>
      <div className="section-title">
        <div>
          <span className="kicker">QUICK LOG</span>
          <h2 id="journal-activities-heading">Add an activity</h2>
        </div>
        <p className="text-xs text-[var(--secondary)]" role="status">{saved ? 'Activity added to journal.' : ''}</p>
      </div>
      <div className="quick-activities">
        {activityTypes.map(({ icon, label }) => (
          <button key={label} type="button" aria-haspopup="dialog" onClick={(event) => {
            trigger.current = event.currentTarget
            setSaved(false)
            setActivity(label)
          }}>
            <span><Icon name={icon}/></span>{label}
          </button>
        ))}
      </div>
      {activity && (
        <LogActivityForm activity={activity} close={close} onSave={() => {
          setSaved(true)
          close()
        }}/>
      )}
    </section>
  )
}
