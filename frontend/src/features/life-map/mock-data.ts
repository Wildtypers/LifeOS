import { lifeDomains, type LifeDomainKey } from './life-domains'

const sampleProgress = {
  physical_health: { value: 78, prev: 70, target: 88 },
  education: { value: 85, prev: 79, target: 92 },
  career: { value: 72, prev: 69, target: 85 },
  finances: { value: 65, prev: 62, target: 80 },
  relationships: { value: 54, prev: 61, target: 75 },
  mental_wellbeing: { value: 71, prev: 67, target: 82 },
  personal_growth: { value: 82, prev: 74, target: 90 },
  lifestyle: { value: 63, prev: 66, target: 78 },
} satisfies Record<LifeDomainKey, { value: number; prev: number; target: number }>

export const domains = lifeDomains.map(({ key, name, color, icon }) => ({
  name, color, icon, ...sampleProgress[key],
}))

export const lifeProfile = {
  score: '71.3',
  monthlyIncrease: '+4.2',
}
