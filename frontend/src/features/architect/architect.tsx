'use client'

import { useState, type FormEvent } from 'react'

import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { formatGoalDate, getGoalDomain, useGoals } from '@/features/goals/goal-store'
import { createBrowserStore } from '@/features/workspace/browser-store'
import { demoVision } from '@/features/workspace/demo-data'

type Vision = { title: string; description: string }

const visionStore = createBrowserStore<Vision | null>('lifeos.architect.vision.v1', null, (stored) => {
  if (!stored || typeof stored !== 'object' || !('title' in stored) || !('description' in stored)) return null
  if (typeof stored.title !== 'string' || typeof stored.description !== 'string') return null

  const title = stored.title.trim()
  return title ? { title, description: stored.description.trim() } : null
}, () => demoVision)

function VisionEditor({ vision, close }: { vision: Vision | null; close: () => void }) {
  const [title, setTitle] = useState(vision?.title ?? '')
  const [description, setDescription] = useState(vision?.description ?? '')
  const [error, setError] = useState('')
  const label = vision ? 'Edit vision' : 'Add vision'

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = title.trim()
    if (!name) {
      setError('Give your vision a title.')
      return
    }
    if (!visionStore.update(() => ({ title: name, description: description.trim() }))) {
      setError('Your vision could not be saved in this browser.')
      return
    }
    close()
  }

  return (
    <Modal close={close} label={label}>
      <form className="wizard" onSubmit={save}>
        <h2>{label}</h2>
        <label className="form-field">
          Vision title
          <input autoFocus required value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="form-field">
          Description (optional)
          <textarea
            className="mt-0! resize-y!"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={close}>Cancel</Button>
          <Button primary type="submit"><Icon name="check" /> Save vision</Button>
        </div>
      </form>
    </Modal>
  )
}

function PersonalVision() {
  const vision = visionStore.useValue()
  const [editing, setEditing] = useState(false)

  return (
    <>
      <Card className="vision-card">
        <div className="col-span-full min-w-0">
          <div className="card-head flex-wrap">
            <div className="min-w-0">
              <span className="kicker">PERSONAL VISION</span>
              <h2 className="break-words">{vision?.title ?? 'Set your direction'}</h2>
            </div>
            <Button onClick={() => setEditing(true)}>{vision ? 'Edit vision' : 'Add vision'}</Button>
          </div>
          {vision
            ? vision.description && <p className="whitespace-pre-wrap break-words">{vision.description}</p>
            : <p>Describe the future you want to work toward.</p>}
        </div>
      </Card>
      {editing && <VisionEditor vision={vision} close={() => setEditing(false)} />}
    </>
  )
}

function GoalRoadmap() {
  const goals = useGoals()
  const columns = [
    { status: 'Planned', goals: goals.filter(({ progress }) => progress === 0) },
    { status: 'In progress', goals: goals.filter(({ progress }) => progress > 0 && progress < 100) },
    { status: 'Completed', goals: goals.filter(({ progress }) => progress === 100) },
  ]

  return (
    <>
      <div className="section-title">
        <h2>Strategic roadmap</h2>
        <ButtonLink href="/goals" primary>Manage goals <Icon name="arrow" /></ButtonLink>
      </div>
      {goals.length === 0 ? (
        <Card><p className="text-sm text-[var(--secondary)]">Goals you create will appear here.</p></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {columns.map(({ status, goals }, index) => (
            <div className="kanban-col" key={status}>
              <div className="kanban-head">
                <span><i className={`dot-${index}`} />{status}</span>
                <b>{goals.length}</b>
              </div>
              {goals.map(({ id, title, domainKey, progress, targetDate }) => {
                const domain = getGoalDomain(domainKey)
                return (
                  <Card className="goal-card break-words" key={id}>
                    <div className="goal-card-top"><span style={{ color: domain.color }}>{domain.name}</span></div>
                    <h3>{title}</h3>
                    <div className="goal-card-progress">
                      <span>{progress}%</span>
                      <div className="progress"><i style={{ width: `${progress}%`, background: domain.color }} /></div>
                    </div>
                    {targetDate && (
                      <div className="goal-card-meta">
                        <span><Icon name="calendar" size={14} /> <time dateTime={targetDate}>{formatGoalDate(targetDate)}</time></span>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

export function Architect() {
  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">LIFE ARCHITECT</p>
          <h1>Design the future deliberately</h1>
          <p>Set a personal vision and track the goals you’re working toward.</p>
        </div>
      </div>
      <PersonalVision />
      <GoalRoadmap />
    </div>
  )
}
