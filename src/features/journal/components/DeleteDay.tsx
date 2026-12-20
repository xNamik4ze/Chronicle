import { useState } from 'react'

interface DeleteDayProps {
  /** With no entry the button still takes space but is hidden, so changing days does not shift the page. */
  available: boolean
  onConfirm: () => void
}

/** Two-step inline day deletion (instead of a browser dialog): click "Delete day", then confirm. */
export function DeleteDay({ available, onConfirm }: DeleteDayProps) {
  const [asking, setAsking] = useState(false)

  return (
    <div className="delete-day" style={available ? undefined : { visibility: 'hidden' }} aria-hidden={!available}>
      {asking ? (
        <div className="delete-day__ask" role="group" aria-label="Confirm deleting this day">
          <span className="delete-day__text" title="This cannot be undone">Delete this day?</span>
          <button
            type="button"
            className="btn btn--small delete-day__yes"
            onClick={() => {
              setAsking(false)
              onConfirm()
            }}
          >
            Yes, delete
          </button>
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setAsking(false)} autoFocus>
            Keep
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn--quiet btn--danger btn--small"
          disabled={!available}
          tabIndex={available ? 0 : -1}
          onClick={() => setAsking(true)}
        >
          Delete day
        </button>
      )}
    </div>
  )
}
