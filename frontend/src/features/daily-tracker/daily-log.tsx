'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon, type IconName } from '@/components/ui/icon'

import './daily-log.css'
import {
  addTrackerItem,
  saveTrackerDay,
  setTrackerItemHidden,
  useDailyTracker,
  type TrackerItem,
  type TrackerKind,
  type TrackerValue,
} from './tracker-store'

const kindOptions: Readonly<Record<TrackerKind, { label: string; icon: IconName }>> = {
  checkbox: { label: 'Yes / No', icon: 'check' },
  rating: { label: 'Rating (1–10)', icon: 'activity' },
  time: { label: 'Time', icon: 'clock' },
  number: { label: 'Number', icon: 'sliders' },
}

const itemIcons: Readonly<Partial<Record<string, IconName>>> = {
  'daily-rating': 'heart',
  'homework-start': 'book',
  bedtime: 'moon',
  exercise: 'activity',
}

type Changes = Record<string, TrackerValue | null>
type Feedback = { date: string; text: string; error: boolean }
type DialogMode = 'add' | 'manage'

function ItemDialog({ mode, items, close, onAdd }: {
  mode: DialogMode
  items: readonly TrackerItem[]
  close: () => void
  onAdd: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [error, setError] = useState('')
  const adding = mode === 'add'

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const label = String(form.get('label') ?? '').trim()
    const kind = form.get('kind') as TrackerKind

    if (!label) {
      setError('Enter a name for this item.')
    } else if (addTrackerItem(label, kind)) {
      dialog.current?.close()
      onAdd()
    } else {
      setError('The item could not be saved in this browser.')
    }
  }

  function toggleItem({ id, hidden }: TrackerItem) {
    const saved = setTrackerItemHidden(id, !hidden)
    setError(saved ? '' : 'The checklist could not be updated in this browser.')
  }

  return (
    <dialog ref={dialog} className="daily-log-dialog" aria-labelledby={titleId} onClose={close}>
      <h2 id={titleId}>{adding ? 'Add checklist item' : 'Manage checklist items'}</h2>
      {adding ? (
        <form onSubmit={submit}>
          <label className="daily-log-dialog-field">
            Item name
            <input className="daily-log-input" name="label" placeholder="e.g. Pages read" required autoFocus onChange={() => setError('')} />
          </label>
          <label className="daily-log-dialog-field">
            Answer type
            <select className="daily-log-input" name="kind" onChange={() => setError('')}>
              {Object.entries(kindOptions).map(([kind, { label }]) => <option key={kind} value={kind}>{label}</option>)}
            </select>
          </label>
          {error && <p className="daily-log-error" role="alert">{error}</p>}
          <div className="daily-log-dialog-actions">
            <Button onClick={() => dialog.current?.close()}>Cancel</Button>
            <Button primary type="submit">Add item</Button>
          </div>
        </form>
      ) : (
        <>
          <p className="daily-log-manage-note">Hidden items keep their logged history.</p>
          <ul className="daily-log-manage-list">
            {items.map((item) => {
              const action = item.hidden ? 'Restore' : 'Hide'

              return (
                <li key={item.id}>
                  <div>
                    <span>{item.label}</span>
                    <small>{kindOptions[item.kind].label}</small>
                  </div>
                  <Button aria-label={`${action} ${item.label}`} onClick={() => toggleItem(item)}>{action}</Button>
                </li>
              )
            })}
          </ul>
          {error && <p className="daily-log-error" role="alert">{error}</p>}
          <div className="daily-log-dialog-actions">
            <Button onClick={() => dialog.current?.close()}>Done</Button>
          </div>
        </>
      )}
    </dialog>
  )
}

function ChecklistItem({ item, value, onChange }: {
  item: TrackerItem
  value: TrackerValue | null
  onChange: (value: TrackerValue | null) => void
}) {
  const id = useId()
  const { kind, label } = item
  const clearable = (kind === 'time' || kind === 'number') && value !== null && value !== ''
  const inputValue = typeof value === 'boolean' ? '' : value ?? ''

  return (
    <li className="daily-log-row">
      <label className="daily-log-item-label" htmlFor={id}>
        <span className="daily-log-item-icon"><Icon name={itemIcons[item.id] ?? kindOptions[kind].icon} size={17} /></span>
        <span>{label}</span>
      </label>
      <div className="daily-log-controls">
        {kind === 'checkbox' ? (
          <select
            id={id}
            className="daily-log-input"
            value={value === null ? '' : String(value)}
            onChange={(event) => {
              const answer = event.currentTarget.value
              onChange(answer === '' ? null : answer === 'true')
            }}
          >
            <option value="">Not logged</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        ) : kind === 'rating' ? (
          <select id={id} className="daily-log-input" value={inputValue} onChange={(event) => onChange(event.currentTarget.value ? Number(event.currentTarget.value) : null)}>
            <option value="">Not logged</option>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => (
              <option key={rating} value={rating}>{rating} / 10</option>
            ))}
          </select>
        ) : (
          <input
            id={id}
            className="daily-log-input"
            type={kind}
            step={kind === 'number' ? 'any' : undefined}
            placeholder={kind === 'number' ? 'Not logged' : undefined}
            value={inputValue}
            onChange={(event) => onChange(event.currentTarget.value || null)}
          />
        )}
        {clearable && (
          <button
            className="daily-log-clear"
            type="button"
            aria-label={`Clear ${label}`}
            title={`Clear ${label}`}
            onClick={() => {
              document.getElementById(id)?.focus()
              onChange(null)
            }}
          >
            <Icon name="x" size={15} />
          </button>
        )}
      </div>
    </li>
  )
}

export function DailyLog() {
  const { items, days, today } = useDailyTracker()
  const [selectedDate, setSelectedDate] = useState<string>()
  const [drafts, setDrafts] = useState<Record<string, Changes>>({})
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null)
  const date = selectedDate ?? today
  const draft = drafts[date] ?? {}
  const visibleItems = items.filter(({ hidden }) => !hidden)
  const customItems = items.filter(({ id }) => id.startsWith('custom-'))
  const hasChanges = visibleItems.some(({ id }) => id in draft)
  const saved = days[date] ?? {}
  const values = { ...saved, ...draft }
  const recorded = visibleItems.filter(({ id }) => values[id] != null && values[id] !== '').length
  const message = feedback?.date === date ? feedback : null

  function updateValue(id: string, value: TrackerValue | null) {
    setDrafts((current) => ({ ...current, [date]: { ...current[date], [id]: value } }))
    setFeedback(null)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!date || !hasChanges) return

    const changes: Changes = {}
    for (const { id, kind } of visibleItems) {
      if (!(id in draft)) continue

      const value = draft[id]
      changes[id] = kind === 'number' && typeof value === 'string' ? Number(value) : value
    }

    if (!saveTrackerDay(date, changes)) {
      setFeedback({ date, text: 'The log could not be saved in this browser.', error: true })
      return
    }

    setDrafts((current) => {
      const remaining = { ...current[date] }
      for (const id of Object.keys(changes)) delete remaining[id]

      const next = { ...current }
      if (Object.keys(remaining).length) next[date] = remaining
      else delete next[date]
      return next
    })
    setFeedback({ date, text: 'Daily log saved.', error: false })
  }

  return (
    <div className="page">
      <header className="hero-row">
        <div>
          <h1>Daily Log</h1>
          <p>Track the habits, times, and ratings that matter to you.</p>
        </div>
      </header>
      <Card className="daily-log-card">
        <div className="daily-log-card-header">
          <div>
            <h2 id="daily-checklist">Daily checklist</h2>
            <p className="daily-log-count">{recorded} of {visibleItems.length} recorded</p>
          </div>
          <div className="daily-log-date-controls">
            <label className="daily-log-date-field">
              Date
              <input
                className="daily-log-input"
                type="date"
                value={date}
                max={today || undefined}
                disabled={!today}
                onChange={(event) => {
                  const nextDate = event.currentTarget.value
                  if (nextDate && nextDate <= today) setSelectedDate(nextDate === today ? undefined : nextDate)
                }}
              />
            </label>
            {date !== today && (
              <Button className="daily-log-subtle" onClick={() => setSelectedDate(undefined)}>Today</Button>
            )}
          </div>
        </div>
        <form onSubmit={save} aria-labelledby="daily-checklist">
          <fieldset disabled={!today}>
            <ul className="daily-log-checklist">
              {visibleItems.map((item) => (
                <ChecklistItem key={item.id} item={item} value={values[item.id] ?? null} onChange={(value) => updateValue(item.id, value)} />
              ))}
            </ul>
            <div className="daily-log-footer">
              <div className="daily-log-item-actions">
                <Button className="daily-log-subtle" aria-haspopup="dialog" onClick={() => setDialogMode('add')}><Icon name="plus" size={16} /> Add item</Button>
                {customItems.length > 0 && (
                  <Button className="daily-log-subtle" aria-haspopup="dialog" onClick={() => setDialogMode('manage')}>Manage items</Button>
                )}
              </div>
              <div className="daily-log-save-actions">
                <p className={message?.error ? "daily-log-error" : "daily-log-feedback"} role={message?.error ? 'alert' : 'status'}>{message?.text}</p>
                <Button primary type="submit" disabled={!hasChanges}>Save log</Button>
              </div>
            </div>
          </fieldset>
        </form>
      </Card>
      {dialogMode && (
        <ItemDialog
          mode={dialogMode}
          items={customItems}
          close={() => setDialogMode(null)}
          onAdd={() => setFeedback({ date, text: 'Checklist item added.', error: false })}
        />
      )}
    </div>
  )
}
