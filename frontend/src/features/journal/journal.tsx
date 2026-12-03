'use client'

import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { PageIntro } from '@/components/ui/page-intro'
import { Stat } from '@/components/ui/stat'
import { useDemoMode } from '@/features/workspace/demo-mode'

import { HistoryCalendar } from './history-calendar'
import { JournalEntry } from './journal-entry'
import { useJournal } from './journal-store'
import { selectedDay, timelineEntries, today } from './mock-data'
import { QuickLog } from './quick-log'

const activityDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })

function ActivityTimeline({ demo }: { demo: boolean }) {
  const { activities } = useJournal()
  const ordered = [...activities].sort((left, right) =>
    right.date.localeCompare(left.date) || (left.startTime || '24:00').localeCompare(right.startTime || '24:00'))

  return (
    <Card>
      <div className="card-head flex-wrap">
        <h2>Activity timeline</h2>
        <ButtonLink href="#journal-activities"><Icon name="plus"/> Add activity</ButtonLink>
      </div>
      {ordered.length > 0 ? (
        <ul className="mt-3">
          {ordered.map(({ id, date, type, title, duration, startTime, domain, notes }) => (
            <li key={id} className="border-t border-[var(--border)] py-3 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-semibold">{title}</h3>
                <time className="text-xs text-[var(--secondary)]" dateTime={startTime ? `${date}T${startTime}` : date}>
                  {activityDate.format(new Date(`${date}T00:00:00Z`))}{startTime && ` · ${startTime}`}
                </time>
              </div>
              {(type !== title || domain || duration) && (
                <p className="mt-1 text-xs text-[var(--secondary)]">{[type !== title && type, domain, duration].filter(Boolean).join(' · ')}</p>
              )}
              {notes && <p className="mt-1 text-xs whitespace-pre-wrap text-[var(--secondary)]">{notes}</p>}
            </li>
          ))}
        </ul>
      ) : demo ? (
        <div className="day-timeline">
          <p className="text-xs text-[var(--secondary)]">Sample activities from {today.label}</p>
          {timelineEntries.map(({ time, title, domain, color, duration }) => (
            <div className="timeline-row" key={title}>
              <time>{time}</time><i style={{ background: color }}/>
              <div><h3>{title}</h3><span>{domain}</span></div>
              <span className="duration">{duration}</span>
            </div>
          ))}
        </div>
      ) : <p className="mt-3 text-xs text-[var(--secondary)]">No activities logged yet.</p>}
    </Card>
  )
}

function JournalHistory() {
  return (
    <>
      <div className="section-title">
        <div>
          <span className="kicker">JOURNAL HISTORY · SAMPLE</span>
          <h2>Patterns across your days</h2>
        </div>
        <label className="mini-search">
          <Icon name="search"/><input aria-label="Search journal" placeholder="Search journal"/>
        </label>
      </div>
      <div className="history-layout">
        <HistoryCalendar/>
        <Card className="day-record">
          <div className="card-head">
            <div>
              <span className="kicker">SELECTED DAY</span>
              <h2>{selectedDay.label}</h2>
            </div>
            <Button>Edit record</Button>
          </div>
          <div className="day-scores">
            {selectedDay.scores.map(score => <Stat key={score.label} {...score}/>)}
          </div>
          <blockquote>{selectedDay.note}</blockquote>
          <h3>Recorded metrics</h3>
          {selectedDay.metrics.map(({ label, value }) => (
            <div className="recorded-metric" key={label}><span>{label}</span><b>{value}</b></div>
          ))}
        </Card>
      </div>
    </>
  )
}

export function Journal() {
  const demo = useDemoMode()

  return (
    <PageIntro
      eyebrow="LIFE JOURNAL"
      title="Today, in your own words"
      text="Record check-ins, write about your day, and log activities."
    >
      <JournalEntry/>
      <ActivityTimeline demo={demo}/>
      <QuickLog/>
      {demo && <JournalHistory/>}
    </PageIntro>
  )
}
