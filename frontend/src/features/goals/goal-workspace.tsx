'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { Stat } from '@/components/ui/stat'
import { lifeDomains } from '@/features/life-map/life-domains'
import { useDemoMode } from '@/features/workspace/demo-mode'

import { addGoal, formatGoalDate, getGoalDomain, updateGoalProgress, useGoals, type Goal } from './goal-store'

function NewGoalDialog({ close }: { close: () => void }) {
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    const domain = lifeDomains.find(({ key }) => key === fields.get('domain'))
    const targetDate = String(fields.get('targetDate') ?? '') || null

    if (!title || !domain) {
      setError('Enter a goal name and choose a life domain.')
      return
    }
    if (!addGoal({ title, domainKey: domain.key, targetDate })) {
      setError('Your goal could not be saved in this browser.')
      return
    }
    close()
  }

  return (
    <Modal close={close} label="New goal">
      <form className="wizard" onSubmit={submit}>
        <h2>What do you want to achieve?</h2>
        <label className="form-field">
          Goal name
          <input autoFocus name="title" required placeholder="e.g. Run a comfortable 10K" />
        </label>
        <div className="form-grid">
          <label className="form-field">
            Life domain
            <select name="domain" required defaultValue="">
              <option value="" disabled>Choose a domain</option>
              {lifeDomains.map(({ key, name }) => <option value={key} key={key}>{name}</option>)}
            </select>
          </label>
          <label className="form-field">
            Target date (optional)
            <input name="targetDate" type="date" />
          </label>
        </div>
        {error && <p className="negative mt-3" role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={close}>Cancel</Button>
          <Button primary type="submit">Create goal <Icon name="arrow" /></Button>
        </div>
      </form>
    </Modal>
  )
}

function GoalProgressDialog({ goal, close }: { goal: Goal; close: () => void }) {
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const progress = Number(fields.get('progress'))
    if (!updateGoalProgress(goal.id, progress)) {
      setError('Your progress could not be saved in this browser.')
      return
    }
    close()
  }

  return (
    <Modal close={close} label="Update goal progress">
      <form className="wizard" onSubmit={submit}>
        <h2 className="[overflow-wrap:anywhere]">{goal.title}</h2>
        <label className="form-field">
          Progress (%)
          <input autoFocus name="progress" type="number" min="0" max="100" step="1" required defaultValue={goal.progress} />
        </label>
        {error && <p className="negative mt-3" role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={close}>Cancel</Button>
          <Button primary type="submit">Save progress <Icon name="check" /></Button>
        </div>
      </form>
    </Modal>
  )
}

type GoalDialog = { kind: 'new' } | { kind: 'progress'; goalId: string }

export function GoalWorkspace({ startNew }: { startNew: boolean }) {
  const router = useRouter()
  const demo = useDemoMode()
  const goals = useGoals()
  const [dialog, setDialog] = useState<GoalDialog | null>(null)
  const completedCount = goals.filter(({ progress }) => progress === 100).length
  const averageProgress = goals.length > 0
    ? Math.round(goals.reduce((total, { progress }) => total + progress, 0) / goals.length)
    : 0
  const goalToEdit = dialog?.kind === 'progress' ? goals.find(({ id }) => id === dialog.goalId) : undefined
  const openNewGoal = () => setDialog({ kind: 'new' })
  const closeDialog = () => {
    setDialog(null)
    if (startNew) router.replace('/goals', { scroll: false })
  }

  return (
    <>
      {demo && (
        <p className="mb-4 text-sm text-[var(--secondary)]">
          Select <strong>Update demo data</strong> in the header to simulate progress. Select <strong>Exit demo</strong> to see your saved goals.
        </p>
      )}
      {goals.length > 0 ? (
        <>
          <div className="goal-summary">
            <Stat label="Total goals" value={String(goals.length)} />
            <Stat label="Active goals" value={String(goals.length - completedCount)} />
            <Stat label="Completed" value={String(completedCount)} />
            <Stat label="Average progress" value={`${averageProgress}%`} />
            <Button primary onClick={openNewGoal} aria-haspopup="dialog"><Icon name="plus" /> New goal</Button>
          </div>
          <Card className="goals-list">
            <h2>{demo ? 'Demo goals' : 'Your goals'}</h2>
            {goals.map(({ id, title, domainKey, progress, targetDate }) => {
              const { name, color, icon } = getGoalDomain(domainKey)
              return (
                <button
                  className="goal-detail-row"
                  style={{ gridTemplateColumns: '38px minmax(0, 1fr) auto auto 18px' }}
                  type="button"
                  key={id}
                  aria-haspopup="dialog"
                  onClick={() => setDialog({ kind: 'progress', goalId: id })}
                >
                  <span className="goal-domain-icon" style={{ color, background: `${color}16` }}><Icon name={icon} /></span>
                  <span>
                    <span className="block text-[9px] text-[var(--muted)]">{name}</span>
                    <span className="mt-1 mb-2 block text-xs font-semibold [overflow-wrap:anywhere]">{title}</span>
                    <span className="progress block" aria-hidden><i style={{ width: `${progress}%`, background: color }} /></span>
                  </span>
                  <strong>{progress}%</strong>
                  <span className="goal-due">
                    {targetDate ? <><Icon name="calendar" size={14} /><time dateTime={targetDate}>{formatGoalDate(targetDate)}</time></> : 'No target date'}
                  </span>
                  <Icon name="chevron" />
                </button>
              )
            })}
          </Card>
        </>
      ) : (
        <Card className="empty-state">
          <h2>No goals yet</h2>
          <p>Create a goal to track its progress.</p>
          <Button primary onClick={openNewGoal} aria-haspopup="dialog"><Icon name="plus" /> New goal</Button>
        </Card>
      )}
      {(startNew || dialog?.kind === 'new') && <NewGoalDialog close={closeDialog} />}
      {goalToEdit && <GoalProgressDialog key={goalToEdit.id} goal={goalToEdit} close={closeDialog} />}
    </>
  )
}
