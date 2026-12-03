import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icon'
import { setDemoMode } from './demo-mode'
import { useDemoUpdate, type DemoUpdateResult } from './demo-update'
import { useWorkspace } from './workspace-context'

const quickActions: readonly { icon: IconName; label: string; path: string }[] = [
  { icon: 'activity', label: 'Log activity', path: '/journal#journal-activities' },
  { icon: 'focus', label: 'Record metric', path: '/daily-log' },
  { icon: 'book', label: 'Write journal entry', path: '/journal#journal-note' },
  { icon: 'target', label: 'Create goal', path: '/goals?new=1' },
  { icon: 'flask', label: 'Start experiment', path: '/lab?new=1' },
]

const goalUpdateMessages = {
  updated: 'Demo goal updated.',
  unavailable: 'No active demo goal.',
  failed: 'Couldn’t update the demo goal.',
} satisfies Record<DemoUpdateResult['goal'], string>

type DemoFeedback = { message: string; isError: boolean }

function DemoUpdateButton({ onResult }: { onResult: (result: DemoUpdateResult | null) => void }) {
  const updateDemo = useDemoUpdate()

  return <Button onClick={() => onResult(updateDemo())}>Update demo data</Button>
}

export function WorkspaceHeader({ current, demo }: { current: string; demo: boolean }) {
  const { openCheckin } = useWorkspace()
  const [quick, setQuick] = useState(false)
  const [demoFeedback, setDemoFeedback] = useState<DemoFeedback | null>(null)
  const quickWrap = useRef<HTMLDivElement>(null)
  const quickId = useId()

  useEffect(() => {
    if (!quick) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !quickWrap.current?.contains(event.target)) setQuick(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [quick])

  useEffect(() => {
    if (!demoFeedback || demoFeedback.isError) return
    const timer = window.setTimeout(() => setDemoFeedback(null), 6000)
    return () => window.clearTimeout(timer)
  }, [demoFeedback])

  function toggleDemo() {
    const saved = setDemoMode(!demo)
    setDemoFeedback(saved ? null : { message: 'Demo mode requires browser session storage.', isError: true })
  }

  function reportDemoUpdate(result: DemoUpdateResult | null) {
    if (!result) {
      setDemoFeedback(null)
      return
    }

    const checkinUpdated = result.checkin === 'updated'
    const checkinMessage = checkinUpdated ? 'Demo check-in updated.' : 'Couldn’t update the demo check-in.'
    const message = checkinUpdated && result.goal === 'updated'
      ? 'Demo check-in and goal updated.'
      : `${checkinMessage} ${goalUpdateMessages[result.goal]}`

    setDemoFeedback({ message, isError: !checkinUpdated || result.goal === 'failed' })
  }

  return (
    <header className="topbar max-lg:h-auto! max-lg:min-h-16 max-lg:flex-wrap max-lg:gap-2 max-lg:px-3! max-lg:py-2!">
      <div className="breadcrumb">
        <span>LifeOS</span><Icon name="chevron" size={14} /><b>{current}</b>
        {demo && <span className="score-chip" role="status">Demo · Sample data</span>}
      </div>
      <div className="top-actions max-lg:flex-wrap">
        <div className={demo ? 'hidden xl:block' : 'hidden lg:block'}>
          <label className="search">
            <Icon name="search" />
            <input placeholder="Search anything..." aria-label="Search anything" />
            <kbd>⌘ K</kbd>
          </label>
        </div>
        <button className="icon-button notification" type="button" aria-label="Notifications"><Icon name="bell" /><i /></button>
        <div className="relative flex flex-wrap gap-2">
          {demo && <DemoUpdateButton onResult={reportDemoUpdate} />}
          <Button onClick={toggleDemo}>{demo ? 'Exit demo' : 'Load demo data'}</Button>
          <p className={demoFeedback
            ? `absolute top-full right-0 z-10 mt-2 w-52 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs ${demoFeedback.isError ? 'negative' : ''}`
            : 'sr-only'} role="status">
            {demoFeedback?.message}
          </p>
        </div>
        <div
          className="quick-wrap"
          ref={quickWrap}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !quick) return
            setQuick(false)
            quickWrap.current?.querySelector('button')?.focus()
          }}
        >
          <Button primary aria-expanded={quick} aria-controls={quickId} onClick={() => setQuick(open => !open)}>
            <Icon name="plus" /> Quick add
          </Button>
          <div className="quick-menu" id={quickId} hidden={!quick}>
            <button type="button" aria-haspopup="dialog" onClick={() => {
              setQuick(false)
              quickWrap.current?.querySelector('button')?.focus()
              openCheckin()
            }}>
              <span><Icon name="calendar" /></span>Daily check-in
            </button>
            {quickActions.map(({ icon, label, path }) => (
              <Link key={path} href={path} onNavigate={() => setQuick(false)}>
                <span><Icon name={icon} /></span>{label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}
