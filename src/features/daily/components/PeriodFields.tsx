
interface PeriodFieldsProps {
  start: string
  end: string
  openEnded: boolean
  label: string
  onStart: (value: string) => void
  onEnd: (value: string) => void
  onOpenEnded: (value: boolean) => void
}

/** Start date, end date and "Open-ended" fields shared by adding and editing a routine. */
export function PeriodFields({ start, end, openEnded, label, onStart, onEnd, onOpenEnded }: PeriodFieldsProps) {
  return (
    <div className="period">
      <label className="period__field">
        <span>Start</span>
        <input type="date" value={start} aria-label={`${label} start date`} onChange={(event) => onStart(event.target.value)} />
      </label>
      <label className="period__field">
        <span>End</span>
        <input
          type="date"
          value={openEnded ? '' : end}
          min={start || undefined}
          disabled={openEnded}
          aria-label={`${label} end date`}
          onChange={(event) => onEnd(event.target.value)}
        />
      </label>
      <label className="period__open">
        <input type="checkbox" checked={openEnded} onChange={(event) => onOpenEnded(event.target.checked)} />
        <span>Open-ended</span>
      </label>
    </div>
  )
}
