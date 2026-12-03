'use client'

import { useSearchParams } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { useDemoMode } from '@/features/workspace/demo-mode'

import { ExperimentPlanDetails, ExperimentWizard, type ExperimentPrefill } from './experiment-controls'
import { ExperimentResults } from './experiment-results'
import { setExperimentStatus, useExperiments, type Experiment, type ExperimentStatus } from './experiment-store'
import { completedExperiments, featuredExperiment, suggestedExperiments } from './mock-data'
import './lab.css'

const tabs = [
  { id: 'active', label: 'Active' },
  { id: 'suggested', label: 'Suggested' },
  { id: 'completed', label: 'Completed' },
  { id: 'archived', label: 'Archived' },
] as const

type Tab = typeof tabs[number]['id']

const statusMessage = {
  active: 'Experiment restored to Active.',
  completed: 'Experiment marked complete.',
  archived: 'Experiment archived.',
}

function FeaturedExperiment() {
  const { comparisons, day, health, hypothesis, next, preliminarySignal, progress, title, totalDays } = featuredExperiment

  return (
    <div className="lab-grid">
      <Card className="featured-experiment">
        <div className="status-row"><span className="live-dot"/> SAMPLE EXPERIMENT <span>Day {day} of {totalDays}</span></div>
        <h2>{title}</h2>
        <p className="hypothesis">“{hypothesis}”</p>
        <div className="progress big"><i style={{ width: `${progress}%` }}/></div>
        <div className="comparison">
          {comparisons.map(({ label, percent }) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{percent}<small>%</small></strong>
              <i style={{ height: `${percent}%` }}/>
            </div>
          ))}
        </div>
        <div className="preliminary">
          <Icon name="sparkles"/>
          <div><b>Preliminary signal</b><p>{preliminarySignal}</p></div>
        </div>
      </Card>
      <div className="lab-side">
        <Card>
          <span className="kicker">EXPERIMENT HEALTH</span>
          <h2>{health.status}</h2>
          <div className="health-score">{health.score}</div>
          <p>{health.note}</p>
          <div className="mini-stats">
            <span><b>{health.checkins}</b> check-ins</span>
            <span><b>{health.completeness}</b> complete</span>
          </div>
        </Card>
        <Card>
          <span className="kicker">UP NEXT</span>
          <h3>{next.title}</h3>
          <p>{next.when}</p>
        </Card>
      </div>
    </div>
  )
}

function SuggestedExperiments({ start }: { start: (prefill: ExperimentPrefill) => void }) {
  return (
    <div className="insight-grid">
      {suggestedExperiments.map(({ icon, color, title, tag, text, question, hypothesis, metric }) => (
        <Card className="insight-card" key={title}>
          <div className="insight-top">
            <span className="insight-icon" style={{ color, background: `${color}15` }}><Icon name={icon} /></span>
            <span className="insight-tag">{tag}</span>
          </div>
          <h3>{title}</h3>
          <p>{text}</p>
          <div className="lab-suggestion-action">
            <Button onClick={() => start({ question, hypothesis, metric })} aria-label={`Use idea for ${title}`}>
              Use idea <Icon name="arrow" />
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

function SavedExperiment({ experiment, changeStatus }: {
  experiment: Experiment
  changeStatus: (id: string, state: ExperimentStatus) => void
}) {
  const { id, status, question } = experiment
  return (
    <Card className="lab-saved-experiment">
      <h2>{question}</h2>
      <ExperimentPlanDetails plan={experiment} />
      <div className="lab-experiment-actions">
        {status === 'active' && <Button onClick={() => changeStatus(id, 'completed')}>Mark complete</Button>}
        {status === 'archived'
          ? <Button onClick={() => changeStatus(id, 'active')}>Restore to Active</Button>
          : <Button onClick={() => changeStatus(id, 'archived')}>Archive</Button>}
      </div>
    </Card>
  )
}

export function Lab() {
  const search = useSearchParams()
  const openFromUrl = search.get('new') === '1'
  const demo = useDemoMode()
  const experiments = useExperiments()
  const [tab, setTab] = useState<Tab>('active')
  const [prefill, setPrefill] = useState<ExperimentPrefill | null>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const selected = experiments.filter(({ status }) => status === tab)
  const count = {
    active: experiments.filter(({ status }) => status === 'active').length + (demo ? 1 : 0),
    suggested: suggestedExperiments.length,
    completed: experiments.filter(({ status }) => status === 'completed').length + (demo ? completedExperiments.length : 0),
    archived: experiments.filter(({ status }) => status === 'archived').length,
  }

  function closeWizard() {
    setPrefill(null)
    if (openFromUrl) {
      const url = new URL(window.location.href)
      url.searchParams.delete('new')
      window.history.replaceState(null, '', url)
    }
  }

  function startExperiment(initial: ExperimentPrefill = {}) {
    setNotice(null)
    setPrefill(initial)
  }

  function changeStatus(id: string, status: ExperimentStatus) {
    if (setExperimentStatus(id, status)) setNotice({ text: statusMessage[status] })
    else setNotice({ text: 'The change could not be saved in this browser.', error: true })
  }

  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">LIFE LAB</p>
          <h1>Test what actually works</h1>
          <p>Turn personal insights into structured, measurable experiments.</p>
        </div>
      </div>
      <div className="page-toolbar lab-toolbar">
        <div className="tabs" role="group" aria-label="Filter experiments">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => { setTab(id); setNotice(null) }}
            >
              {label}<span aria-hidden="true">{count[id]}</span>
            </button>
          ))}
        </div>
        <Button primary onClick={() => startExperiment()}><Icon name="plus" /> New experiment</Button>
      </div>
      {notice && <p className={notice.error ? 'lab-error' : 'lab-notice'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {tab === 'suggested' ? <SuggestedExperiments start={startExperiment} /> : (
        <div className="lab-experiment-list">
          {selected.map((experiment) => <SavedExperiment key={experiment.id} experiment={experiment} changeStatus={changeStatus} />)}
          {demo && tab === 'active' && <FeaturedExperiment />}
          {demo && tab === 'completed' && <ExperimentResults />}
          {count[tab] === 0 && (
            <Card className="lab-empty">
              <h2>{tab === 'active' ? 'No active experiments' : tab === 'completed' ? 'No completed experiments' : 'No archived experiments'}</h2>
              {tab === 'active' && <p>Start with a question or choose an idea from Suggested.</p>}
            </Card>
          )}
        </div>
      )}
      {(prefill || openFromUrl) && (
        <ExperimentWizard initial={prefill ?? {}} close={closeWizard} onLaunch={() => {
          setTab('active')
          setNotice({ text: 'Experiment launched.' })
          closeWizard()
        }} />
      )}
    </div>
  )
}
