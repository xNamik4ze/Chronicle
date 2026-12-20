import { useState, type FormEvent } from 'react'
import { toDateKey } from '../../../core/dateKey'
import { CREATOR_LABEL, FORMAT_CHOICES, KIND_LABEL, progressOf, shapeOf, STATUS_LABELS } from '../look'
import { MAX_CREATOR, MAX_PROGRESS, MAX_TITLE, normalizeFormat } from '../schema'
import type { NewShelfItem, ShelfFormat, ShelfItem, ShelfKind, ShelfStatus } from '../types'

interface ItemFormProps {
  /** With `item` it edits; without it adds a new item. */
  item?: ShelfItem
  /** Preselected status when adding (the shelf whose + was clicked). */
  initialStatus: ShelfStatus
  initialKind: ShelfKind
  /** Preselected format when adding from a finished shelf (anime, novel, ...). */
  initialFormat?: ShelfFormat
  /** Existing series names, suggested while typing. */
  seriesOptions: readonly string[]
  error: string | null
  onSubmit: (data: NewShelfItem) => Promise<void>
  onCancel: () => void
}

const KINDS: readonly ShelfKind[] = ['book', 'film']
const STATUSES: readonly ShelfStatus[] = ['want', 'active', 'done']

/** Form for adding or editing a shelf item. */
export function ItemForm({ item, initialStatus, initialKind, initialFormat, seriesOptions, error, onSubmit, onCancel }: ItemFormProps) {
  const [kind, setKind] = useState<ShelfKind>(item?.kind ?? initialKind)
  const [format, setFormat] = useState<ShelfFormat>(normalizeFormat(item?.kind ?? initialKind, item?.format ?? initialFormat))
  const [series, setSeries] = useState(item?.series ?? '')
  const [title, setTitle] = useState(item?.title ?? '')
  const [creator, setCreator] = useState(item?.creator ?? '')
  const [originalTitle, setOriginalTitle] = useState(item?.originalTitle ?? '')
  const [total, setTotal] = useState(item && item.total > 0 ? String(item.total) : '')
  const [paperback, setPaperback] = useState(item?.paperback ?? false)
  const [status, setStatus] = useState<ShelfStatus>(item?.status ?? initialStatus)
  const [pending, setPending] = useState(false)

  const progress = progressOf(shapeOf({ kind, format, paperback }))
  const choices = FORMAT_CHOICES[kind]

  function chooseKind(next: ShelfKind) {
    setKind(next)
    setFormat(normalizeFormat(next, undefined))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || pending) return
    const today = toDateKey()
    const count = Math.min(MAX_PROGRESS, Math.floor(Number(total) || 0))
    const startedOn = item?.startedOn ?? (status === 'want' ? null : today)
    const finishedOn = status === 'done' ? (item?.finishedOn ?? today) : null
    setPending(true)
    try {
      await onSubmit({
        kind,
        format: normalizeFormat(kind, format),
        series,
        title,
        creator,
        originalTitle: format === 'novel' ? '' : originalTitle,
        status,
        total: progress ? count : 0,
        paperback: format === 'novel' && paperback,
        startedOn,
        finishedOn,
        ...(item ? {} : { current: status === 'done' && count > 0 ? count : 0 }),
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="shelf-form" onSubmit={(event) => void handleSubmit(event)}>
      <p className="shelf-detail__label">{item ? 'Edit' : 'Add to your shelf'}</p>

      <div className="pills" role="radiogroup" aria-label="Kind">
        {KINDS.map((value) => (
          <button key={value} type="button" role="radio" aria-checked={kind === value} className="pills__pill" data-on={kind === value} onClick={() => chooseKind(value)}>
            {KIND_LABEL[value]}
          </button>
        ))}
      </div>

      <div className="pills" role="radiogroup" aria-label="Format">
        {choices.map((choice) => (
            <button key={choice.value} type="button" role="radio" aria-checked={format === choice.value} className="pills__pill" data-on={format === choice.value} onClick={() => setFormat(choice.value)}>
              {choice.label}
            </button>
        ))}
      </div>

      <label className="shelf-field">
        <span>Title</span>
        <input type="text" value={title} maxLength={MAX_TITLE} autoFocus required onChange={(event) => setTitle(event.target.value)} />
      </label>

      <label className="shelf-field">
        <span>{CREATOR_LABEL[kind]} (optional)</span>
        <input type="text" value={creator} maxLength={MAX_CREATOR} onChange={(event) => setCreator(event.target.value)} />
      </label>

      {format !== 'novel' && (
        <label className="shelf-field">
          <span>Original title (optional)</span>
          <input type="text" value={originalTitle} maxLength={MAX_CREATOR} lang="ja" placeholder={format === 'anime' || format === 'manga' || format === 'lightnovel' ? 'e.g. 葬送のフリーレン — shown on the spine' : ''} onChange={(event) => setOriginalTitle(event.target.value)} />
        </label>
      )}

      <label className="shelf-field">
        <span>Series (optional) — links the novel, manga and anime of one work</span>
        <input type="text" value={series} maxLength={MAX_CREATOR} list="shelf-series-options" onChange={(event) => setSeries(event.target.value)} />
        <datalist id="shelf-series-options">
          {seriesOptions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>

      {progress && (
        <label className="shelf-field">
          <span>{progress.total} (optional)</span>
          <input type="text" inputMode="numeric" value={total} onChange={(event) => setTotal(event.target.value.replace(/\D/g, '').slice(0, 5))} />
        </label>
      )}

      {format === 'novel' && (
        <label className="shelf-check">
          <input type="checkbox" checked={paperback} onChange={(event) => setPaperback(event.target.checked)} />
          <span>Paperback (plain spine, no leather)</span>
        </label>
      )}

      <div className="pills" role="radiogroup" aria-label="Status">
        {STATUSES.map((value) => (
          <button key={value} type="button" role="radio" aria-checked={status === value} className="pills__pill" data-on={status === value} onClick={() => setStatus(value)}>
            {STATUS_LABELS[kind][value]}
          </button>
        ))}
      </div>

      {error && (
        <p className="shelf-error" role="alert">
          {error}
        </p>
      )}

      <div className="shelf-detail__actions">
        <button type="submit" className="shelf-btn" disabled={!title.trim() || pending}>
          {item ? 'Save' : 'Add'}
        </button>
        <button type="button" className="shelf-btn shelf-btn--quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
