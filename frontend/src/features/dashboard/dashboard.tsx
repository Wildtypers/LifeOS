'use client'

import Link from 'next/link'

import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { useDemoMode } from '@/features/workspace/demo-mode'

import { DashboardGoals } from './dashboard-goals'
import { DashboardOverview } from './dashboard-overview'
import { activeExperiment, weeklyReview } from './mock-data'

export function Dashboard() {
  const demo = useDemoMode()

  return (
    <div className="page">
      <DashboardOverview />

      <Card className="section-title">
        <div>
          <span className="kicker">LIFE INTELLIGENCE</span>
          <h2>{demo ? 'Sample insights' : 'No insights yet'}</h2>
        </div>
        <Link className="text-link" href="/intelligence">Open Life Intelligence <Icon name="arrow" size={15} /></Link>
      </Card>

      <div className={demo ? 'lower-grid' : 'mt-4'}>
        {demo && <Card>
          <div className="card-head">
            <div>
              <span className="kicker">LIFE LAB · SAMPLE</span>
              <h2>Active experiments</h2>
            </div>
            <Link href="/lab" className="text-link">View all</Link>
          </div>
          <div className="experiment">
            <div className="experiment-icon"><Icon name="flask" /></div>
            <div className="experiment-main">
              <div className="status-row">
                <span className="live-dot" /> IN PROGRESS <span>Day {activeExperiment.currentDay} of {activeExperiment.totalDays}</span>
              </div>
              <h3>{activeExperiment.title}</h3>
              <p>{activeExperiment.question}</p>
              <div className="progress"><i style={{ width: `${activeExperiment.progress}%` }} /></div>
              <div className="experiment-meta">
                <span>Primary outcome <b>{activeExperiment.outcome}</b></span>
                <span>Early signal <b className="positive">{activeExperiment.signal}</b></span>
              </div>
            </div>
            <Link href="/lab" className="icon-button" aria-label="View sample experiments"><Icon name="chevron" /></Link>
          </div>
        </Card>}
        <DashboardGoals />
      </div>

      {demo && <Card className="weekly-review">
        <div className="review-header">
          <div className="review-mark"><Icon name="sparkles" /></div>
          <div>
            <span className="kicker">WEEKLY REVIEW · SAMPLE · {weeklyReview.period}</span>
            <h2>Your week in perspective</h2>
          </div>
          <span className="review-score">{weeklyReview.score} <small>/ 10</small></span>
        </div>
        <div className="review-columns">
          {weeklyReview.highlights.map(({ label, tone, icon, title, text }) => (
            <div key={label}>
              <span className={`review-label ${tone}`}><Icon name={icon} size={14} /> {label}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </Card>}
    </div>
  )
}
