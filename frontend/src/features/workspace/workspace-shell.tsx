'use client'

import { usePathname } from 'next/navigation'
import { Fragment, type ReactNode, useEffect, useState } from 'react'
import { Icon } from '@/components/ui/icon'
import { useDemoMode } from './demo-mode'
import { managementLinks, workspaceLinks } from './navigation'
import { QuickCheckin } from './quick-checkin'
import { WorkspaceContext } from './workspace-context'
import { WorkspaceHeader } from './workspace-header'
import { WorkspaceSidebar } from './workspace-sidebar'

const links = [
  ...workspaceLinks,
  ...managementLinks,
  { path: '/daily-log', label: 'Daily Log' },
  { path: '/trends', label: 'Trends' },
]

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const demo = useDemoMode()
  const modeKey = demo ? 'demo' : 'workspace'
  const [collapsed, setCollapsed] = useState(false)
  const [light, setLight] = useState(false)
  const [checkin, setCheckin] = useState(false)
  const [checkinSavedAt, setCheckinSavedAt] = useState<number>()
  const current = links.find(link => link.path === pathname)?.label ?? 'Overview'

  useEffect(() => {
    if (checkinSavedAt === undefined) return
    const timer = window.setTimeout(() => setCheckinSavedAt(undefined), 3500)
    return () => window.clearTimeout(timer)
  }, [checkinSavedAt])

  return (
    <WorkspaceContext.Provider value={{ openCheckin: () => setCheckin(true) }}>
      <div className={light ? 'app light' : 'app'}>
        <WorkspaceSidebar
          pathname={pathname}
          collapsed={collapsed}
          light={light}
          toggleTheme={() => setLight(value => !value)}
          toggleSidebar={() => setCollapsed(value => !value)}
        />
        <main className={collapsed ? 'main collapsed' : 'main'}>
          <WorkspaceHeader current={current} demo={demo} />
          <Fragment key={modeKey}>{children}</Fragment>
        </main>
        {checkin && <QuickCheckin key={modeKey} close={() => setCheckin(false)} onSaved={() => setCheckinSavedAt(Date.now())} />}
        <div className={checkinSavedAt === undefined ? 'sr-only' : 'success-toast'} role="status">
          {checkinSavedAt !== undefined && <><Icon name="check" size={16} /> Check-in saved.</>}
        </div>
      </div>
    </WorkspaceContext.Provider>
  )
}
