import { useMemo, useState, type KeyboardEvent } from 'react'
import { averageRating, SHAPE_LABEL, shapeOf, shortDate } from '../look'
import { MAX_NOTE, normalizeFormat } from '../schema'
import type { ShelfItem, ShelfItemChanges } from '../types'

interface CornerPanelsProps {
  items: readonly ShelfItem[]
  /** The item open in the book; its note fills the card on the right. */
  selected: ShelfItem | null
  onChange: (changes: ShelfItemChanges) => void
  onOpenDetails: () => void
}

/** The four finished shelves, in the order of the wheel, for the small bar chart. */
const FINISHED: readonly { title: string; formats: readonly string[] }[] = [
  { title: 'Anime', formats: ['anime'] },
  { title: 'Light novel & Manga', formats: ['lightnovel', 'manga'] },
  { title: 'Novel', formats: ['novel'] },
  { title: 'Movies & TV', formats: ['movie', 'tv'] },
]

function Stars({ value }: { value: number }) {
  return (
    <span className="corner__stars" role="img" aria-label={value > 0 ? `${value} of 5 stars` : 'Not rated'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} data-on={n <= Math.round(value)} aria-hidden="true">
          ★
        </i>
      ))}
    </span>
  )
}

/** The note of the open item, written and saved in place (Enter or leaving the box saves, Esc discards the edit). */
function NoteCard({ item, onChange, onOpenDetails }: { item: ShelfItem; onChange: (changes: ShelfItemChanges) => void; onOpenDetails: () => void }) {
  const [draft, setDraft] = useState<string | null>(null)

  function save() {
    if (draft === null) return
    const next = draft.trim()
    setDraft(null)
    if (next !== item.note) onChange({ note: next })
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.blur()
    }
    if (event.key === 'Escape') {
      setDraft(null)
      event.currentTarget.blur()
    }
  }

  const dates = [item.startedOn && `Started ${shortDate(item.startedOn)}`, item.finishedOn && `Finished ${shortDate(item.finishedOn)}`].filter(Boolean).join(' · ')

  return (
    <>
      <div className="corner__who">
        <b title={item.title}>{item.title}</b>
        <small>{[item.creator, SHAPE_LABEL[shapeOf(item)]].filter(Boolean).join(' · ')}</small>
      </div>
      <div className="corner__rate">
        <Stars value={item.rating} />
        {dates && <small>{dates}</small>}
      </div>
      <textarea
        className="corner__note"
        rows={5}
        value={draft ?? item.note}
        maxLength={MAX_NOTE}
        placeholder="What stayed with you? A line or two…"
        aria-label={`Note on ${item.title}`}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={onKey}
      />
      <div className="corner__foot">
        <small>
          {(draft ?? item.note).length}/{MAX_NOTE}
        </small>
        <button type="button" onClick={onOpenDetails}>
          Open details
        </button>
      </div>
    </>
  )
}

/** Two glass cards in the top corners of the stage: library totals on the left, the note of the open item on the right. */
export function CornerPanels({ items, selected, onChange, onOpenDetails }: CornerPanelsProps) {
  const data = useMemo(() => {
    const done = items.filter((item) => item.status === 'done')
    const year = String(new Date().getFullYear())
    const bars = FINISHED.map((shelf) => ({ title: shelf.title, count: done.filter((item) => shelf.formats.includes(normalizeFormat(item.kind, item.format))).length }))
    return {
      active: items.filter((item) => item.status === 'active').length,
      want: items.filter((item) => item.status === 'want').length,
      done: done.length,
      thisYear: done.filter((item) => item.finishedOn?.startsWith(year)).length,
      average: averageRating(done),
      bars,
      most: Math.max(1, ...bars.map((bar) => bar.count)),
    }
  }, [items])

  return (
    <>
      <aside className="corner corner--left" aria-label="Library at a glance">
        <header>
          <h3>Library</h3>
          <span>{items.length} titles</span>
        </header>
        <div className="corner__tiles">
          <div>
            <b>{data.active}</b>
            <small>Reading</small>
          </div>
          <div>
            <b>{data.want}</b>
            <small>Saved</small>
          </div>
          <div>
            <b>{data.done}</b>
            <small>Finished</small>
          </div>
        </div>
        <p className="corner__line">
          <span>{data.thisYear} finished this year</span>
          <span className="corner__avg">
            <Stars value={data.average ?? 0} />
            {data.average === null ? '' : data.average.toFixed(1)}
          </span>
        </p>
        <ul className="corner__bars">
          {data.bars.map((bar) => (
            <li key={bar.title}>
              <span>{bar.title}</span>
              <i style={{ ['--fill' as string]: bar.count / data.most }} aria-hidden="true" />
              <em>{bar.count}</em>
            </li>
          ))}
        </ul>
      </aside>

      <aside className="corner corner--right" aria-label="Note">
        <header>
          <h3>Note</h3>
          <span>{selected ? 'saved as you type' : 'open book'}</span>
        </header>
        {selected ? <NoteCard key={selected.id} item={selected} onChange={onChange} onOpenDetails={onOpenDetails} /> : <p className="corner__none">Pick a spine to read, or write, your note on it.</p>}
      </aside>
    </>
  )
}
