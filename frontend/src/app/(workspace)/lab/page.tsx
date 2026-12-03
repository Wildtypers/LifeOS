import { Suspense } from 'react'

import { Lab } from '@/features/lab/lab'

export default function Page() {
  return (
    <Suspense fallback={<div className="page" role="status">Loading experiments…</div>}>
      <Lab />
    </Suspense>
  )
}
