'use client'

import { useState } from 'react'

type RadarDomain = {
  name: string
  value: number | null
  prev: number | null
  target?: number | null
  color: string
}

type Point = { x: number; y: number }

const centerX = 190
const centerY = 170
const radius = 128
const gridLevels = [20, 40, 60, 80, 100]

function angleAt(index: number, count: number) {
  return -Math.PI / 2 + index * Math.PI * 2 / count
}

function pointAt(angle: number, distance: number): Point {
  return {
    x: centerX + Math.cos(angle) * distance,
    y: centerY + Math.sin(angle) * distance,
  }
}

function scorePoint(angle: number, score: number | null | undefined) {
  return score == null ? null : pointAt(angle, radius * score / 100)
}

function polygon(points: Point[]) {
  return points.map(({ x, y }) => `${x},${y}`).join(' ')
}

function completePolygon(points: (Point | null)[]) {
  if (points.length >= 3 && points.every(point => point !== null)) {
    return polygon(points)
  }
}

function describeDomain({ name, value, prev, target }: RadarDomain) {
  const current = value === null ? 'No current score.' : `Current ${value} out of 100.`
  const previous = prev === null ? '' : ` Previous ${prev} out of 100.`
  const goal = target == null ? '' : ` Target ${target} out of 100.`
  return `${name}. ${current}${previous}${goal}`
}

export function RadarChart({ domains, large = false }: { domains: readonly RadarDomain[]; large?: boolean }) {
  const [hoveredName, setHoveredName] = useState<string | null>(null)
  const [focusedName, setFocusedName] = useState<string | null>(null)
  const active = domains.find(domain => domain.name === (hoveredName ?? focusedName))
  const change = active?.value != null && active.prev !== null
    ? Math.round((active.value - active.prev) * 10) / 10
    : null
  const axes = domains.map((domain, index) => {
    const angle = angleAt(index, domains.length)
    return {
      domain,
      angle,
      current: scorePoint(angle, domain.value),
      previous: scorePoint(angle, domain.prev),
      target: scorePoint(angle, domain.target),
    }
  })
  const currentShape = completePolygon(axes.map(axis => axis.current))
  const previousShape = completePolygon(axes.map(axis => axis.previous))
  const targetShape = completePolygon(axes.map(axis => axis.target))

  return (
    <div className="radar-wrap">
      <svg className="radar-chart" viewBox="0 0 380 360" style={{ maxWidth: large ? 480 : 390 }} role="group" aria-label="Life domain progress radar chart">
        {gridLevels.map(level => (
          <polygon key={level} points={polygon(axes.map(({ angle }) => pointAt(angle, radius * level / 100)))} className="radar-grid" />
        ))}
        {axes.map(({ domain, angle }) => {
          const edge = pointAt(angle, radius)
          return (
            <line
              key={domain.name}
              x1={centerX}
              y1={centerY}
              x2={edge.x}
              y2={edge.y}
              className="radar-grid"
            />
          )
        })}
        {targetShape && <polygon points={targetShape} className="radar-target" />}
        {previousShape && <polygon points={previousShape} className="radar-prev" />}
        {currentShape && <polygon points={currentShape} className="radar-current" />}
        {axes.map(({ domain, angle, current, previous, target }) => {
          const label = pointAt(angle, 151)
          const textAnchor = Math.abs(label.x - centerX) < 10 ? 'middle' : label.x < centerX ? 'end' : 'start'

          return (
            <g
              key={domain.name}
              className="radar-point"
              role="img"
              aria-label={describeDomain(domain)}
              tabIndex={current || previous || target ? 0 : undefined}
              onMouseEnter={() => setHoveredName(domain.name)}
              onMouseLeave={() => setHoveredName(null)}
              onFocus={() => setFocusedName(domain.name)}
              onBlur={() => setFocusedName(null)}
            >
              {target && !targetShape && (
                <>
                  <circle cx={target.x} cy={target.y} r="10" className="radar-hit" />
                  <circle cx={target.x} cy={target.y} r="8" className="radar-target" />
                </>
              )}
              {previous && !previousShape && (
                <>
                  <circle cx={previous.x} cy={previous.y} r="10" className="radar-hit" />
                  <circle cx={previous.x} cy={previous.y} r="6" className="radar-prev" />
                </>
              )}
              {current && (
                <>
                  <circle cx={current.x} cy={current.y} r="10" className="radar-hit" />
                  <circle cx={current.x} cy={current.y} r="3.5" fill={domain.color} stroke="var(--surface)" strokeWidth="2" />
                </>
              )}
              <text x={label.x} y={label.y} textAnchor={textAnchor} dominantBaseline="middle">{domain.name.split(' ')[0]}</text>
            </g>
          )
        })}
      </svg>
      {active && (
        <div className="chart-tooltip" aria-hidden="true">
          <div className="tooltip-title"><span style={{ background: active.color }} />{active.name}</div>
          {active.value === null
            ? <div>No current score</div>
            : <strong>{active.value}<small>/100</small></strong>}
          {active.prev !== null && <div><span>Previous</span><b>{active.prev}</b></div>}
          {active.target != null && <div><span>Target</span><b>{active.target}</b></div>}
          {change !== null && <div><span>Change</span><b className={change < 0 ? 'negative' : 'positive'}>{change > 0 ? `+${change}` : change}</b></div>}
        </div>
      )}
    </div>
  )
}
