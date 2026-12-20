interface StarsProps {
  value: number
  onChange: (next: number) => void
}

/** Five stars. Clicking the selected star clears the rating. */
export function Stars({ value, onChange }: StarsProps) {
  return (
    <div className="stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
          className="stars__star"
          data-on={star <= value}
          onClick={() => onChange(value === star ? 0 : star)}
        >
          ★
        </button>
      ))}
    </div>
  )
}
