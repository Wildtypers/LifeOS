'use client'

import { Card } from '@/components/ui/card'
import { Insight } from '@/components/ui/insight'
import { Stat } from '@/components/ui/stat'
import { useDemoMode } from '@/features/workspace/demo-mode'

import { CorrelationHeatmap } from './correlation-heatmap'
import { analysisStats, detectedPatterns } from './mock-data'
import { NetworkGraph } from './network-graph'
import { RelationshipExplorer } from './relationship-explorer'

function DemoIntelligence() {
  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">LIFE INTELLIGENCE · SAMPLE DATA</p>
          <h1>What influences your life?</h1>
          <p>Explore example relationships and recommendations.</p>
        </div>
      </div>
      <div className="stats-strip">
        {analysisStats.map((stat) => <Stat key={stat.label} {...stat} />)}
      </div>
      <div className="intel-grid">
        <Card>
          <div className="card-head">
            <div>
              <span className="kicker">RELATIONSHIP MAP</span>
              <h2>Connected signals</h2>
            </div>
          </div>
          <NetworkGraph />
          <p className="chart-note">Solid lines show positive relationships. Dashed lines show negative relationships.</p>
        </Card>
        <CorrelationHeatmap />
      </div>
      <div className="section-title">
        <div>
          <span className="kicker">DETECTED PATTERNS</span>
          <h2>What the sample data suggests</h2>
        </div>
      </div>
      <div className="insight-grid">
        {detectedPatterns.map((pattern) => <Insight key={pattern.title} {...pattern} />)}
      </div>
      <RelationshipExplorer />
    </div>
  )
}

export function Intelligence() {
  const demo = useDemoMode()
  if (demo) return <DemoIntelligence />

  return (
    <div className="page">
      <div className="hero-row">
        <div>
          <h1>Life Intelligence</h1>
        </div>
      </div>
      <Card className="empty-state">
        <h2>No insights yet</h2>
        <p>Analysis of saved check-ins is still in development.</p>
      </Card>
    </div>
  )
}
