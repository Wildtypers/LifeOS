import { GoalWorkspace } from './goal-workspace'

export function Goals({ startNew }: { startNew: boolean }) {
  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">GOALS</p>
          <h1>Goals that move your life forward</h1>
          <p>Set goals by life domain and track your progress.</p>
        </div>
      </div>
      <GoalWorkspace startNew={startNew} />
    </div>
  )
}
