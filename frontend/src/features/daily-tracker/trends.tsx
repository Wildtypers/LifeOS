'use client'

import { useRef, useState, type KeyboardEvent } from 'react'

import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'

import { type TrackerItem, type TrackerValue, useDailyTracker } from './tracker-store'
import './trends.css'

const ranges = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
] as const
type Range = typeof ranges[number]['value']
type Reading = { date: string; day: number; value: TrackerValue }

const dayMs = 86_400_000
const dayMinutes = 1_440
const noonMinutes = 720
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
const monthYear = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
const axisNumber = new Intl.NumberFormat(undefined, { notation: 'compact', maximumSignificantDigits: 4 })
const exactNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 17 })
const percent = new Intl.NumberFormat(undefined, { style: 'percent' })

function timeInMinutes(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

function formatClock(minutes: number) {
  return clock.format((minutes % dayMinutes) * 60_000)
}

function formatNumber(value: number, onAxis = false) {
  const magnitude = Math.abs(value)
  if (magnitude >= 1e9 || (magnitude > 0 && magnitude < 1e-4)) {
    return onAxis ? value.toExponential(1) : value.toExponential()
  }
  return (onAxis ? axisNumber : exactNumber).format(value)
}

function formatReading(value: TrackerValue, item: TrackerItem) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'string') return formatClock(timeInMinutes(value))
  const number = formatNumber(value)
  return item.kind === 'rating' ? `${number} / 10` : number
}

function plotValue(value: TrackerValue, bedtime: boolean) {
  if (typeof value !== 'string') return Number(value)
  const minutes = timeInMinutes(value)
  return bedtime && minutes < noonMinutes ? minutes + dayMinutes : minutes
}

function valueTicks(values: readonly number[], kind: TrackerItem['kind'], bedtime: boolean) {
  if (kind === 'rating') return [1, 4, 7, 10]
  if (kind === 'checkbox') return [0, 1]

  let minimum = values[0]
  let maximum = minimum
  for (const value of values) {
    minimum = Math.min(minimum, value)
    maximum = Math.max(maximum, value)
  }

  if (kind === 'time') {
    const step = Math.max(30, Math.ceil((maximum - minimum) / 120) * 30)
    const startOfClock = bedtime ? noonMinutes : 0
    const endOfClock = startOfClock + dayMinutes - 1
    const bottom = Math.max(startOfClock, Math.floor(minimum / step) * step - step / 2)
    const top = Math.min(endOfClock, Math.ceil(maximum / step) * step + step / 2)
    const ticks = [bottom]
    for (let tick = Math.ceil(bottom / step) * step; tick < top; tick += step) {
      if (tick > bottom) ticks.push(tick)
    }
    return [...ticks, top]
  }

  if (minimum === maximum) return [minimum]
  const zeroPosition = position(0, minimum, maximum)
  const midpoint = zeroPosition >= 20 && zeroPosition <= 80 ? 0 : minimum / 2 + maximum / 2
  return [...new Set([minimum, midpoint, maximum])]
}

function position(value: number, start: number, end: number) {
  const span = end - start
  if (span === 0) return 50
  if (Number.isFinite(span)) return ((value - start) / span) * 100

  // Halving the endpoints keeps the difference finite for large signed readings.
  return ((value / 2 - start / 2) / (end / 2 - start / 2)) * 100
}

function TrendChart({ item, readings, start, end }: {
  item: TrackerItem
  readings: readonly Reading[]
  start: number
  end: number
}) {
  const [selectedDate, setSelectedDate] = useState<string>()
  const plot = useRef<HTMLDivElement>(null)
  const bedtime = item.id === 'bedtime'
  const checkbox = item.kind === 'checkbox'
  const values = readings.map(({ value }) => plotValue(value, bedtime))
  const ticks = valueTicks(values, item.kind, bedtime)
  const needsExactTicks = item.kind === 'number' && new Set(ticks.map((tick) => formatNumber(tick, true))).size < ticks.length
  const y = (value: number) => {
    const percentage = 100 - position(value, ticks[0], ticks[ticks.length - 1])
    return checkbox ? 20 + percentage * 0.6 : percentage
  }
  const x = (day: number) => position(day, start, end)
  const dateTicks = [...new Set([start, Math.round((start + end) / 2), end])]
  const dateFormat = end - start > 365 ? monthYear : shortDate
  const points = readings.map((reading, index) => ({ ...reading, x: x(reading.day), y: y(values[index]) }))
  const path = checkbox ? '' : points.map((point, index) => {
    const previous = points[index - 1]
    const command = previous && point.day - previous.day === 1 ? 'L' : 'M'
    return `${command} ${point.x} ${point.y}`
  }).join(' ')

  const selected = points.find(({ date }) => date === selectedDate) ?? points[points.length - 1]
  const yesCount = checkbox ? readings.filter(({ value }) => value === true).length : 0
  const loggedDays = `${readings.length} logged ${readings.length === 1 ? 'day' : 'days'}`

  function movePointFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = points.length - 1
    const targets: Record<string, number> = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(last, index + 1),
      Home: 0,
      End: last,
    }
    if (!Object.hasOwn(targets, event.key)) return
    event.preventDefault()
    plot.current?.querySelectorAll('button')[targets[event.key]]?.focus()
  }

  return (
    <figure className="tracker-trend-chart" aria-label={`${item.label} trend`}>
      <div className="tracker-trend-heading">
        <div>
          <h2>{item.label}</h2>
          <p>{checkbox ? `${yesCount} of ${loggedDays} marked Yes (${percent.format(yesCount / readings.length)})` : loggedDays}</p>
        </div>
        <div className="tracker-trend-selection">
          <time dateTime={selected.date}>{fullDate.format(selected.day * dayMs)}</time>
          <strong>{formatReading(selected.value, item)}</strong>
        </div>
      </div>
      <div className="tracker-trend-grid">
        <div className="tracker-trend-value-axis" aria-hidden="true">
          {ticks.map((tick) => {
            let label = formatNumber(tick, !needsExactTicks)
            if (item.kind === 'time') label = formatClock(tick)
            if (checkbox) label = tick ? 'Yes' : 'No'
            return <span style={{ top: `${y(tick)}%` }} key={tick}>{label}</span>
          })}
        </div>
        <div className="tracker-trend-plot" ref={plot}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ticks.map((tick) => (
              <line key={tick} x1="0" x2="100" y1={y(tick)} y2={y(tick)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
            ))}
            {path && <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
          </svg>
          {points.map((point, index) => {
            const label = `${fullDate.format(point.day * dayMs)}, ${formatReading(point.value, item)}`
            const active = selected.date === point.date
            const previous = points[index - 1]
            const next = points[index + 1]
            const gap = Math.min(previous ? point.x - previous.x : 100, next ? next.x - point.x : 100)
            return (
              <button
                className="tracker-trend-point"
                type="button"
                key={point.date}
                tabIndex={active ? 0 : -1}
                aria-current={active || undefined}
                aria-label={label}
                title={label}
                data-no={point.value === false || undefined}
                style={{ left: `${point.x}%`, top: `${point.y}%`, width: `min(1.25rem, ${gap}%)` }}
                onClick={() => setSelectedDate(point.date)}
                onFocus={() => setSelectedDate(point.date)}
                onKeyDown={(event) => movePointFocus(event, index)}
              />
            )
          })}
        </div>
        <div className="tracker-trend-date-axis" aria-hidden="true">
          {dateTicks.map((day) => (
            <span key={day} style={{ left: `${x(day)}%`, transform: `translateX(-${x(day)}%)` }}>
              {dateFormat.format(day * dayMs)}
            </span>
          ))}
        </div>
      </div>
      <figcaption>
        {bedtime && 'Bedtimes after midnight are plotted later than evening times.'}
        {bedtime && ' '}
        Select a point for its exact reading. Use the arrow keys after focusing a point.
      </figcaption>
    </figure>
  )
}

export function Trends() {
  const { items, days, today } = useDailyTracker()
  const [selectedId, setSelectedId] = useState('daily-rating')
  const [range, setRange] = useState<Range>('30')
  const item = items.find(({ id }) => id === selectedId) ?? items[0]
  const history: Reading[] = item ? Object.entries(days).flatMap(([date, values]) => {
    const value = values[item.id]
    return value === undefined ? [] : [{ date, day: Date.parse(date) / dayMs, value }]
  }).sort((first, second) => first.day - second.day) : []

  const end = range === 'all' ? history.at(-1)?.day : Date.parse(today) / dayMs
  const start = range === 'all' ? history[0]?.day : Number(end) - Number(range) + 1
  const readings = start !== undefined && end !== undefined
    ? history.filter(({ day }) => day >= start && day <= end)
    : []

  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <h1>Trends</h1>
          <p>See how your daily log changes over time.</p>
        </div>
      </div>
      <Card className="tracker-trends">
        {item && (
          <div className="tracker-trend-filters">
            <label>
              Tracked item
              <select value={item.id} onChange={(event) => setSelectedId(event.currentTarget.value)}>
                {items.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label>
              Date range
              <select value={range} onChange={(event) => {
                const value = ranges.find(({ value }) => value === event.currentTarget.value)?.value
                if (value) setRange(value)
              }}>
                {ranges.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
        )}
        {item && readings.length > 0 && start !== undefined && end !== undefined ? (
          <TrendChart key={item.id} item={item} readings={readings} start={start} end={end} />
        ) : (
          <div className="tracker-trend-empty">
            <h2>{history.length ? 'No readings in this range' : 'No readings yet'}</h2>
            {history.length ? <Button onClick={() => setRange('all')}>Show all time</Button> : (
              <>
                <p>Add a reading in your daily log to see it here.</p>
                <ButtonLink href="/daily-log"><Icon name="arrow" /> Open daily log</ButtonLink>
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
