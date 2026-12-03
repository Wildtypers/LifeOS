'use client'

import Link from 'next/link'

import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { formatGoalDate, getGoalDomain, useGoals } from '@/features/goals/goal-store'

export function DashboardGoals() {
  const goals = useGoals()
  const activeGoals = goals.filter(({ progress }) => progress < 100).slice(0, 3)

  return (
    <Card>
      <div className="card-head">
        <div>
          <span className="kicker">GOALS</span>
          <h2>Active priorities</h2>
        </div>
        <Link className="text-link" href="/goals">Manage goals <Icon name="arrow" size={15} /></Link>
      </div>
      {activeGoals.length === 0 && <p>No active goals.</p>}
      {activeGoals.map(({ id, title, domainKey, targetDate, progress }) => {
        const { name, color } = getGoalDomain(domainKey)

        return (
          <div className="goal-row" key={id}>
            <div className="goal-main">
              <i style={{ background: color }} />
              <div>
                <h3 className="[overflow-wrap:anywhere]">{title}</h3>
                <span>
                  {name}
                  {targetDate && <> · Due <time dateTime={targetDate}>{formatGoalDate(targetDate)}</time></>}
                </span>
              </div>
            </div>
            <div className="goal-progress">
              <div><i style={{ width: `${progress}%`, background: color }} /></div>
              <b>{progress}%</b>
            </div>
          </div>
        )
      })}
    </Card>
  )
}
