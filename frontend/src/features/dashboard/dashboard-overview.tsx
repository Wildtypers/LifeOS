'use client'

import Link from 'next/link'
import { useState } from 'react'

import { Sparkline } from '@/components/charts/sparkline'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon, type IconName } from '@/components/ui/icon'
import { checkinRanges, getCheckinPeriods, type CheckinRange } from '@/features/checkins/checkin-period'
import { useCheckins, type Checkin, type CheckinReadings } from '@/features/checkins/checkin-store'
import { buildLifeProfile } from '@/features/life-map/life-profile'
import { LifeScoreChart } from '@/features/life-map/life-score-chart'
import { useDemoMode } from '@/features/workspace/demo-mode'
import { useWorkspace } from '@/features/workspace/workspace-context'

const metrics: {
  key: keyof CheckinReadings
  name: string
  icon: IconName
  color: string
  unit: string
  min: number
  max: number
}[] = [
  { key: 'mood', name: 'Mood', icon: 'heart', color: '#F472B6', unit: 'out of 10', min: 1, max: 10 },
  { key: 'energy', name: 'Energy', icon: 'bolt', color: '#FBBF24', unit: 'out of 10', min: 1, max: 10 },
  { key: 'stress', name: 'Stress', icon: 'activity', color: '#FB923C', unit: 'out of 10', min: 1, max: 10 },
  { key: 'sleepHours', name: 'Sleep', icon: 'sleep', color: '#60A5FA', unit: 'hrs', min: 0, max: 24 },
  { key: 'focusedWorkHours', name: 'Focused work', icon: 'focus', color: '#818CF8', unit: 'hrs', min: 0, max: 24 },
]

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})
const readingFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

function getTrendPoints(readings: { date: string; value: number }[], min: number, max: number) {
  const first = Date.parse(readings[0].date)
  const last = Date.parse(readings[readings.length - 1].date)

  return readings.map(({ date, value }) => {
    const x = 105 * (Date.parse(date) - first) / (last - first)
    const y = 34 - 30 * (value - min) / (max - min)
    return `${x},${y}`
  }).join(' ')
}

function CheckinMetrics({ checkins }: { checkins: Checkin[] }) {
  return (
    <section className="metrics-panel" aria-label="Daily check-in readings">
      <div className="section-inline">
        <div>
          <span className="kicker">KEY SIGNALS</span>
          <h2>Average daily readings</h2>
        </div>
      </div>
      <div className="metric-grid" aria-live="polite">
        {metrics.map(({ key, name, icon, color, unit, min, max }) => {
          const readings = checkins.flatMap((checkin) => {
            const value = checkin[key]
            return value === undefined ? [] : [{ date: checkin.date, value }]
          })
          const count = readings.length
          const total = readings.reduce((sum, { value }) => sum + value, 0)

          return (
            <Card key={key} className="metric-card">
              <div className="metric-top">
                <span className="metric-icon" style={{ color, background: `${color}16` }}>
                  <Icon name={icon} />
                </span>
                {count > 0 && <span className="score-chip">{count} {count === 1 ? 'day' : 'days'}</span>}
              </div>
              <div>
                <strong>{count > 0 ? readingFormat.format(total / count) : '—'}</strong>
                <span>{count > 0 ? unit : 'No readings'}</span>
              </div>
              {count > 1
                ? <Sparkline points={getTrendPoints(readings, min, max)} color={color} />
                : <div className="sparkline" aria-hidden />}
              <p>{name}</p>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

function DashboardLifeMap({ current, previous }: { current: Checkin[]; previous: Checkin[] }) {
  const { domains, scoredCount } = buildLifeProfile(current, previous)
  const hasCurrent = scoredCount > 0
  const hasScores = hasCurrent || domains.some((domain) => domain.prev !== null)

  return (
    <Card className="life-map-card flex min-h-0! flex-col">
      <div className="card-head">
        <div>
          <span className="kicker">YOUR LIFE MAP</span>
          <h2>Life profile</h2>
        </div>
        {hasScores && (
          <span className="score-chip" aria-live="polite">
            {hasCurrent ? <><i />{scoredCount} of {domains.length} domains scored</> : 'No current scores'}
          </span>
        )}
      </div>
      {hasScores ? (
        <LifeScoreChart domains={domains} />
      ) : (
        <div className="empty-state">
          <h2>No Life Map scores for these dates</h2>
          <p>Log mood, energy, or stress in a daily check-in to score a domain.</p>
        </div>
      )}
      <div className="mt-auto flex justify-end">
        <Link className="text-link" href="/life-map">View full Life Map <Icon name="arrow" size={15} /></Link>
      </div>
    </Card>
  )
}

export function DashboardOverview() {
  const demo = useDemoMode()
  const [range, setRange] = useState<CheckinRange>(demo ? 'Last 90 days' : 'This month')
  const [customizing, setCustomizing] = useState(false)
  const { openCheckin } = useWorkspace()
  const { checkins, today } = useCheckins()
  const { current, previous } = getCheckinPeriods(checkins, today, range)

  return (
    <>
      <div className="hero-row">
        <div>
          {today && (
            <p className="eyebrow"><time dateTime={today}>{dateFormat.format(new Date(today))}</time></p>
          )}
          <h1>Your dashboard</h1>
        </div>
        <div className="hero-actions">
          <select value={range} onChange={(event) => setRange(event.target.value as CheckinRange)} aria-label="Date range">
            {checkinRanges.map((dateRange) => <option key={dateRange}>{dateRange}</option>)}
          </select>
          <Button onClick={() => setCustomizing((active) => !active)}>
            <Icon name="sliders" /> Customize
          </Button>
          <Button primary onClick={openCheckin}>
            <Icon name="check" /> Daily check-in
          </Button>
        </div>
      </div>
      {customizing && (
        <div className="notice">
          <Icon name="sparkles" />
          <div>
            <b>Dashboard customization is active</b>
            <span>Choose which metrics appear and drag cards to reorder them.</span>
          </div>
          <button type="button" aria-label="Dismiss customization notice" onClick={() => setCustomizing(false)}>
            <Icon name="x" />
          </button>
        </div>
      )}
      <div className="overview-grid">
        <DashboardLifeMap current={current} previous={previous} />
        <CheckinMetrics checkins={current} />
      </div>
    </>
  )
}
