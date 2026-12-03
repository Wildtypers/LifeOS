import { Fragment } from 'react'

import type { LifeDomainProfile } from './life-profile'

const periods = [
  { key: 'value', label: 'Current period', color: 'bg-[var(--accent)]' },
  { key: 'prev', label: 'Prior period', color: 'border border-dashed border-[var(--secondary)] bg-[var(--surface-3)]' },
] as const

const ticks = [0, 25, 50, 75, 100]
const scoreRows = 'grid auto-rows-[18px] gap-2 py-4'

export function LifeScoreChart({ domains }: { domains: readonly LifeDomainProfile[] }) {
  const plottedDomains = domains.flatMap((domain) => {
    const scores = periods.flatMap((period) => {
      const score = domain[period.key]
      return score === null ? [] : [{ ...period, score }]
    })
    return scores.length ? [{ name: domain.name, scores }] : []
  })
  if (!plottedDomains.length) return null

  const displayedPeriods = periods.filter(({ key }) => domains.some((domain) => domain[key] !== null))

  return (
    <figure className="my-6 flex min-h-56 flex-col justify-center gap-5 pb-6" aria-label="Life Map scores out of 100">
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-[var(--secondary)]">
        {displayedPeriods.map(({ key, label, color }) => (
          <span className="inline-flex items-center gap-2" key={key}>
            <i className={`h-2.5 w-4 rounded-sm ${color}`} aria-hidden />{label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(3.75rem,7rem)_minmax(0,1fr)_1.5rem] gap-x-2 sm:gap-x-3">
        <div
          className="pointer-events-none relative col-start-2 border-b border-[var(--border)]"
          style={{ gridRow: `1 / ${plottedDomains.length + 1}` }}
          aria-hidden
        >
          {ticks.map((tick) => (
            <span className="absolute inset-y-0 w-px bg-[var(--border)]" style={{ left: `${tick}%` }} key={tick}>
              <span className="absolute top-full mt-2 -translate-x-1/2 text-[10px] tabular-nums text-[var(--secondary)]">{tick}</span>
            </span>
          ))}
        </div>

        {plottedDomains.map(({ name, scores }, index) => {
          const row = index + 1
          return (
            <Fragment key={name}>
              <span className="col-start-1 self-center text-right text-xs font-medium [overflow-wrap:anywhere]" style={{ gridRow: row }} aria-hidden>
                {name}
              </span>
              <div className={`relative col-start-2 ${scoreRows}`} style={{ gridRow: row }} aria-hidden>
                {scores.map(({ key, color, score }) => (
                  <span className={`h-3 self-center rounded-sm ${color}`} style={{ width: `${score}%` }} key={key} />
                ))}
              </div>
              <div className={`col-start-3 ${scoreRows}`} style={{ gridRow: row }}>
                {scores.map(({ key, label, score }) => (
                  <span className="self-center text-right text-xs font-semibold tabular-nums" key={key}>
                    <span className="sr-only">{name}, {label}, </span>{score}<span className="sr-only"> out of 100</span>
                  </span>
                ))}
              </div>
            </Fragment>
          )
        })}
      </div>
    </figure>
  )
}
