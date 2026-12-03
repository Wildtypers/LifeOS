import { useId } from 'react'

type RatingProps = {
  label: string
  value: number | undefined
  set: (value: number) => void
}

export function Rating({ label, value, set }: RatingProps) {
  const id = useId()

  return (
    <div className="rating">
      <div>
        <label htmlFor={id}>{label}</label>
        {value === undefined ? <b><small>Choose a rating</small></b> : <b>{value}<small>/10</small></b>}
      </div>
      <input
        id={id}
        type="range"
        min="1"
        max="10"
        value={value ?? 5}
        aria-valuetext={value === undefined ? 'Choose a rating from 1 to 10' : `${value} out of 10`}
        onChange={event => set(event.currentTarget.valueAsNumber)}
        onPointerUp={event => {
          if (value === undefined) set(event.currentTarget.valueAsNumber)
        }}
        onKeyDown={event => {
          if (value === undefined && event.key === 'Enter') {
            event.preventDefault()
            set(event.currentTarget.valueAsNumber)
          }
        }}
      />
      <div className="range-labels"><span>Low</span><span>High</span></div>
    </div>
  )
}
