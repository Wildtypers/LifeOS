export const activeExperiment = {
  title: 'Morning vs. evening studying',
  question: 'Does studying before 11 AM improve retention?',
  currentDay: 8,
  totalDays: 14,
  progress: 57,
  outcome: 'Quiz performance',
  signal: '+11.2%',
}

export const weeklyReview = {
  period: 'MAY 5–11',
  score: '8.1',
  highlights: [
    {
      label: 'MOMENTUM',
      tone: 'positive',
      icon: 'arrow',
      title: 'Consistency is compounding',
      text: 'You completed 5 workouts and maintained a stable bedtime on 6 of 7 nights. Both are trending above your 8-week average.',
    },
    {
      label: 'WATCH',
      tone: 'attention',
      icon: 'activity',
      title: 'Social time is narrowing',
      text: 'Connection time fell 22% below your target. Consider protecting one low-pressure social block this week.',
    },
    {
      label: 'NEXT ACTION',
      tone: 'accent',
      icon: 'target',
      title: 'Protect the morning window',
      text: 'Schedule your most demanding study block between 8–11 AM while your current experiment continues.',
    },
  ],
} as const
