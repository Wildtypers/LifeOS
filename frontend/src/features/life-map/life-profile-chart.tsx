import { Card } from '@/components/ui/card'
import { checkinRanges, type CheckinRange } from '@/features/checkins/checkin-period'

import type { LifeDomainProfile } from './life-profile'
import { LifeScoreChart } from './life-score-chart'

type LifeProfileChartProps = {
  domains: readonly LifeDomainProfile[]
  range: CheckinRange
  setRange: (range: CheckinRange) => void
}

export function LifeProfileChart({ domains, range, setRange }: LifeProfileChartProps) {
  const hasCurrentScores = domains.some((domain) => domain.value !== null)
  const hasPriorScores = domains.some((domain) => domain.prev !== null)

  return (
    <Card className="large-map">
      <div className="card-head">
        <h2>Life profile</h2>
        <select value={range} onChange={(event) => setRange(event.target.value as CheckinRange)} aria-label="Date range">
          {checkinRanges.map((option) => <option key={option}>{option}</option>)}
        </select>
      </div>
      {hasCurrentScores || hasPriorScores ? (
        <>
          <LifeScoreChart domains={domains} />
          {!hasCurrentScores && (
            <p className="mt-2 text-center text-xs text-[var(--secondary)]">No scores for the selected period.</p>
          )}
        </>
      ) : (
        <div className="empty-state">
          <h3 className="mb-1 text-base font-semibold">No scores for the selected period</h3>
          <p>Log mood, energy, or stress to see your Life Map.</p>
        </div>
      )}
    </Card>
  )
}
