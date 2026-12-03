'use client'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type JournalHistoryProps = {
  notes: Readonly<Record<string, string>>
  selectedDate: string
  onOpen: (date: string) => void
}

const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' })

export function JournalHistory({ notes, selectedDate, onOpen }: JournalHistoryProps) {
  const entries = Object.entries(notes).sort(([left], [right]) => right.localeCompare(left))

  return (
    <Card>
      <h2>Saved entries</h2>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--secondary)]">No journal entries yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {entries.map(([date, note]) => {
            const label = formatDate.format(new Date(`${date}T00:00:00Z`))
            const current = selectedDate === date

            return (
              <li className="flex items-start justify-between gap-3 py-3 last:pb-0" key={date}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <time className="font-semibold" dateTime={date}>{label}</time>
                    {current && <span className="text-xs text-[var(--secondary)]">In editor</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm whitespace-pre-line text-[var(--secondary)] [overflow-wrap:anywhere]">{note.trim()}</p>
                </div>
                <Button
                  aria-label={`Open entry for ${label}`}
                  aria-current={current ? 'date' : undefined}
                  onClick={() => onOpen(date)}
                >
                  Open
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
