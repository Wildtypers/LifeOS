import { Card } from '@/components/ui/card'

export function LifeMapAnalysis() {
  return (
    <div className="mt-5">
      <Card>
        <details>
          <summary className="cursor-pointer font-semibold">How Life Map scores are calculated</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--secondary)]">
            <li>Physical health uses your average energy rating multiplied by 10.</li>
            <li>Mental well-being averages your mood and reverse-scored stress, then multiplies by 10. Reverse-scored stress is 11 minus your average stress rating. A single available rating sets the score on its own.</li>
            <li>Sleep and focused work are shown as average hours per recorded day.</li>
            <li>The prior period covers the same number of days immediately before the selected range.</li>
          </ul>
        </details>
      </Card>
    </div>
  )
}
