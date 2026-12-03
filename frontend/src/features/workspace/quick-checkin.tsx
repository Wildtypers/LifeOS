import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { Rating } from '@/components/ui/rating'
import { type CheckinReadings, useCheckins } from '@/features/checkins/checkin-store'

export function QuickCheckin({ close }: { close: () => void }) {
  const { todayCheckin, saveCheckin } = useCheckins()
  const [draft, setDraft] = useState<CheckinReadings>({})
  const [error, setError] = useState('')
  const mood = draft.mood ?? todayCheckin?.mood
  const energy = draft.energy ?? todayCheckin?.energy

  function updateRating(key: 'mood' | 'energy', value: number) {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
  }

  function save() {
    if (mood === undefined && energy === undefined) {
      setError('Choose a mood or energy rating to save.')
    } else if (Object.keys(draft).length === 0 || saveCheckin(draft)) {
      close()
    } else {
      setError('Your check-in could not be saved. Check your browser storage and try again.')
    }
  }

  return (
    <Modal close={close} label="Daily check-in">
      <div className="quick-checkin">
        <span className="kicker">DAILY CHECK-IN</span>
        <h2>Take a moment to check in</h2>
        <p>This usually takes less than a minute.</p>
        <Rating label="Mood" value={mood} set={(value) => updateRating('mood', value)} />
        <Rating label="Energy" value={energy} set={(value) => updateRating('energy', value)} />
        {error && <p role="alert">{error}</p>}
        <div className="wizard-actions">
          <Button onClick={close}>Not now</Button>
          <Button primary onClick={save}>Save check-in <Icon name="check" /></Button>
        </div>
      </div>
    </Modal>
  )
}
