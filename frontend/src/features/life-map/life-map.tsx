'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { getCheckinPeriods, type CheckinRange } from '@/features/checkins/checkin-period'
import { useCheckins } from '@/features/checkins/checkin-store'
import { useDemoMode } from '@/features/workspace/demo-mode'
import { useWorkspace } from '@/features/workspace/workspace-context'

import { LifeMapAnalysis } from './life-map-analysis'
import { buildLifeProfile } from './life-profile'
import { LifeProfileChart } from './life-profile-chart'

const readingFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const changeFormat = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })

export function LifeMap() {
  const demo = useDemoMode()
  const [range, setRange] = useState<CheckinRange>(demo ? 'Last 90 days' : 'This month')
  const { checkins, today } = useCheckins()
  const { openCheckin } = useWorkspace()
  const { current, previous } = getCheckinPeriods(checkins, today, range)
  const { domains, scoredCount } = buildLifeProfile(current, previous)
  const priorScores = domains.filter((domain) => domain.prev !== null)

  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">LIFE MAP</p>
          <h1>Your life, in perspective</h1>
          <p>See how your daily check-ins add up across life domains.</p>
        </div>
        <div className="hero-actions">
          <Button primary onClick={openCheckin}><Icon name="check" /> Daily check-in</Button>
        </div>
      </div>

      <div className="life-map-layout">
        <LifeProfileChart domains={domains} range={range} setRange={setRange} />
        <Card className="profile-panel">
          <span className="kicker">DOMAINS WITH SCORES</span>
          <div className="big-score" aria-live="polite">{scoredCount}<small>/{domains.length}</small></div>
          <p>{current.length} {current.length === 1 ? 'check-in day' : 'check-in days'} in this period.</p>
          <div className="divider" />
          <h3>Prior period scores</h3>
          {priorScores.length === 0 && <p>No scores for the prior period.</p>}
          {priorScores.map(({ name, color, prev }) => prev !== null && (
            <div className="priority-row" key={name}>
              <span><i style={{ background: color }} />{name}</span>
              <b>{prev}/100</b>
            </div>
          ))}
        </Card>
      </div>

      <div className="section-title">
        <h2>Domain breakdown</h2>
      </div>
      <div className="domain-grid">
        {domains.map(({ name, color, icon, value, prev, readings }) => {
          const change = value !== null && prev !== null ? value - prev : null

          return (
            <Card className="domain-card" key={name}>
              <div className="domain-head">
                <span style={{ color, background: `${color}15` }}><Icon name={icon} /></span>
                {change !== null && (
                  <b
                    className={change < 0 ? 'negative' : change > 0 ? 'positive' : undefined}
                    title="Change from prior period"
                  >
                    {changeFormat.format(change)} pt
                  </b>
                )}
              </div>
              <h3>{name}</h3>
              {value === null ? <strong aria-label="No score">—</strong> : (
                <>
                  <strong>{value}<small>/100</small></strong>
                  <div className="progress"><i style={{ width: `${value}%`, background: color }} /></div>
                </>
              )}
              {readings.length > 0 && (
                <div className="mt-2 space-y-1">
                  {readings.map(({ label, average, unit, days }) => (
                    <p key={label}>
                      {label} avg. {readingFormat.format(average)}{unit === 'rating' ? '/10' : ' hrs'}
                      {' · '}{days} {days === 1 ? 'day' : 'days'}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>

      <LifeMapAnalysis />
    </div>
  )
}
