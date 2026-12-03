import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Rating } from '@/components/ui/rating'
import { type CheckinReadings, useCheckins } from '@/features/checkins/checkin-store'

export function QuickCheckin({ close, onSaved }: { close: () => void; onSaved: () => void }) {
  const { today, todayCheckin, saveCheckin } = useCheckins()
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<CheckinReadings>({})
  const [error, setError] = useState('')
  const mood = draft.mood ?? todayCheckin?.mood
  const energy = draft.energy ?? todayCheckin?.energy

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function updateRating(key: 'mood' | 'energy', value: number) {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!today) return

    if (mood === undefined && energy === undefined) {
      setError('Choose a mood or energy rating to save.')
      return
    }
    const hasChanges = Object.keys(draft).length > 0
    if (hasChanges && !saveCheckin(draft)) {
      setError('Your check-in could not be saved. Check your browser storage and try again.')
      return
    }
    dialog.current?.close()
    if (hasChanges) onSaved()
  }

  return (
    <dialog ref={dialog} className="modal quick-checkin-dialog" aria-label="Daily check-in" onClose={close}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          event.currentTarget.close()
        }
      }}
    >
      <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => dialog.current?.close()}>
        <Icon name="x" />
      </button>
      <form className="quick-checkin" onSubmit={save}>
        <span className="kicker">DAILY CHECK-IN</span>
        <h2>Take a moment to check in</h2>
        <p>This usually takes less than a minute.</p>
        <Rating label="Mood" value={mood} set={(value) => updateRating('mood', value)} />
        <Rating label="Energy" value={energy} set={(value) => updateRating('energy', value)} />
        {error && <p role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={() => dialog.current?.close()}>Not now</Button>
          <Button primary type="submit" disabled={!today}>Save check-in <Icon name="check" /></Button>
        </div>
      </form>
    </dialog>
  )
}
