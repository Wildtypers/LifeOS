import type { IconName } from '@/components/ui/icon'

export const lifeDomains = [
  { key: 'physical_health', name: 'Physical health', color: '#34D399', icon: 'heart' },
  { key: 'education', name: 'Education', color: '#60A5FA', icon: 'book' },
  { key: 'career', name: 'Career', color: '#A78BFA', icon: 'layers' },
  { key: 'finances', name: 'Finances', color: '#FBBF24', icon: 'wallet' },
  { key: 'relationships', name: 'Relationships', color: '#F472B6', icon: 'users' },
  { key: 'mental_wellbeing', name: 'Mental well-being', color: '#2DD4BF', icon: 'brain' },
  { key: 'personal_growth', name: 'Personal growth', color: '#818CF8', icon: 'sparkles' },
  { key: 'lifestyle', name: 'Lifestyle', color: '#FB923C', icon: 'sun' },
] as const satisfies readonly { key: string; name: string; color: string; icon: IconName }[]

export type LifeDomainKey = (typeof lifeDomains)[number]['key']
