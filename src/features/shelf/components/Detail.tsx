import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { toDateKey } from '../../../core/dateKey'
import { animeColors, lightNovelColors, mangaColor, movieTint, progressOf, SHAPE_LABEL, shapeOf, shortDate, spineColor, STATUS_LABELS, statusChanges, tvTint } from '../look'
import { MAX_NOTE } from '../schema'
import type { ShelfItem, ShelfItemChanges, ShelfStatus } from '../types'
import { NumberField } from './NumberField'
import { Stars } from './Stars'

interface DetailProps {
  item: ShelfItem
  /** Other items in the same series (may be on another shelf). */
  siblings: readonly ShelfItem[]
  onSelect: (id: string) => void
  onChange: (changes: ShelfItemChanges) => void
  onEdit: () => void
  onDelete: () => void
}

const STATUSES: readonly ShelfStatus[] = ['want', 'active', 'done']

/** Status line under the title of a film cover. */
function filmStatus(item: ShelfItem, shape: 'movie' | 'series' | 'anime'): string {
  if (item.status === 'done') return shape === 'movie' && item.finishedOn ? `SEEN ${shortDate(item.finishedOn).toUpperCase()}` : 'COMPLETE'
  if (item.status === 'active') return item.current ? `EP ${item.current}${item.total ? ` / ${item.total}` : ''}` : 'NOW SHOWING'
  return 'UP NEXT'
}

/** Large front cover of the open item, same collector's-edition family as its spine. Colors come from the same per-item picks. */
export function Cover({ item }: { item: ShelfItem }) {
  const shape = shapeOf(item)
  const title = item.title
  const creator = item.creator && <small>{item.creator}</small>
  const crest = <i className="cv__crest" />
  const wrap = (vars: Record<string, string>, children: ReactNode) => (
    <div className={`cv cv--${shape === 'paperback' ? 'novel' : shape}`} style={vars}>
      {children}
    </div>
  )

  if (shape === 'movie') {
    return wrap({ '--c': movieTint(item) }, <><i className="cv__ap" /><h3>{title}</h3>{creator}<em>{filmStatus(item, shape)}</em><i className="cv__gold" /></>)
  }
  if (shape === 'series') {
    return wrap({ '--g': tvTint(item) }, <>{crest}<h3>{title}</h3>{creator}<em>{filmStatus(item, shape)}</em><i className="cv__notch" /></>)
  }
  if (shape === 'anime') {
    const [deep, bright] = animeColors(item)
    return wrap({ '--a': deep, '--a2': bright }, (
      <>
        <i className="cv__sak cv__sak--1">✿</i>
        <i className="cv__sak cv__sak--2">❀</i>
        <h3 lang={item.originalTitle ? 'ja' : undefined}>{item.originalTitle || title}</h3>
        {item.originalTitle && <small>{title}</small>}
        <em>{filmStatus(item, shape)}</em>
        <i className="cv__gold" />
      </>
    ))
  }
  if (shape === 'lightnovel') {
    const [cloth, shade] = lightNovelColors(item)
    return wrap({ '--b': cloth, '--b2': shade }, <><i className="cv__frame" />{crest}<h3 lang={item.originalTitle ? 'ja' : undefined}>{item.originalTitle || title}</h3>{item.originalTitle && <small>{title}</small>}{creator}<i className="cv__ribbon" /></>)
  }
  if (shape === 'manga') {
    const vol = item.status === 'done' ? '✓' : item.current ? String(item.current) : ''
    return wrap({ '--s': mangaColor(item) }, <><i className="cv__vol">VOL.<b>{vol}</b></i><h3 lang={item.originalTitle ? 'ja' : undefined}>{item.originalTitle || title}</h3>{item.originalTitle && <small>{title}</small>}{creator}<i className="cv__seal">巻</i></>)
  }
  return wrap({ '--n': spineColor(item) }, <><i className="cv__frame" /><i className="cv__orn">❦</i><h3>{title}</h3>{creator}<i className="cv__band cv__band--top" /><i className="cv__band cv__band--bottom" /></>)
}

/** Decorative strip of episode/volume progress. */
function Episodes({ item }: { item: ShelfItem }) {
  if (item.total < 1 || item.total > 60) return null
  return (
    <div className="eps" aria-hidden="true">
      {Array.from({ length: item.total }, (_, index) => (
        <i key={index} data-state={index < item.current ? 'done' : index === item.current ? 'next' : 'todo'} />
      ))}
    </div>
  )
}

/** "Now open" panel: details of the selected item, with parts per type (book pages, movie ticket, anime episodes). */
export function Detail({ item, siblings, onSelect, onChange, onEdit, onDelete }: DetailProps) {
  const [noteDraft, setNoteDraft] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const labels = STATUS_LABELS[item.kind]
  const shape = shapeOf(item)
  const progress = progressOf(shape)
  const showEpisodes = shape === 'series' || shape === 'anime'
  const ratio = item.total > 0 ? Math.min(1, item.current / item.total) : 0

  function saveNote() {
    if (noteDraft === null) return
    const next = noteDraft.trim()
    setNoteDraft(null)
    if (next !== item.note) onChange({ note: next })
  }

  function handleNoteKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.blur()
    }
    if (event.key === 'Escape') {
      setNoteDraft(null)
      event.currentTarget.blur()
    }
  }

  const dates = [item.startedOn && `Started ${shortDate(item.startedOn)}`, item.finishedOn && `Finished ${shortDate(item.finishedOn)}`].filter(Boolean)

  return (
    <div className="shelf-detail">
      <p className="shelf-detail__label">Now open</p>
      <Cover key={item.id} item={item} />
      <h2 className="shelf-detail__title">{item.title}</h2>
      <p className="shelf-detail__meta">
        {[item.creator, SHAPE_LABEL[shape]].filter(Boolean).join(' · ')}
      </p>
      {item.series && (
        <div className="shelf-series">
          <p>Series · {item.series}</p>
          {siblings.length > 0 && (
            <div className="shelf-series__list">
              {siblings.map((other) => (
                <button key={other.id} type="button" className="shelf-series__chip" onClick={() => onSelect(other.id)}>
                  {SHAPE_LABEL[shapeOf(other)]} · {STATUS_LABELS[other.kind][other.status]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="pills" role="radiogroup" aria-label="Status">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={item.status === status}
            className="pills__pill"
            data-on={item.status === status}
            onClick={() => item.status !== status && onChange(statusChanges(item, status, toDateKey()))}
          >
            {labels[status]}
          </button>
        ))}
      </div>

      {progress && item.status !== 'want' && (
        <div className="progress">
          <div className="progress__row">
            <span>{progress.label}</span>
            <NumberField value={item.current} label={`${progress.label} reached`} onSave={(current) => onChange({ current })} />
            <span>/</span>
            <NumberField value={item.total} label={`Total ${progress.total.toLowerCase()}`} onSave={(total) => onChange({ total })} />
            {shape !== 'novel' && shape !== 'paperback' && (
              <button
                type="button"
                className="shelf-btn shelf-btn--small"
                disabled={item.total > 0 && item.current >= item.total}
                onClick={() => onChange({ current: item.current + 1 })}
              >
                +1
              </button>
            )}
          </div>
          {item.total > 0 && (
            <div className="progress__bar" aria-hidden="true">
              <i style={{ width: `${ratio * 100}%` }} />
            </div>
          )}
          {showEpisodes && <Episodes item={item} />}
        </div>
      )}

      <Stars value={item.rating} onChange={(rating) => onChange({ rating })} />

      <textarea
        className="shelf-note"
        rows={3}
        value={noteDraft ?? item.note}
        maxLength={MAX_NOTE}
        placeholder="What stayed with you? A line or two…"
        aria-label="Your impression"
        onChange={(event) => setNoteDraft(event.target.value)}
        onBlur={saveNote}
        onKeyDown={handleNoteKey}
      />

      {dates.length > 0 && <p className="shelf-detail__dates">{dates.join(' · ')}</p>}

      <div className="shelf-detail__actions">
        <button type="button" className="shelf-btn shelf-btn--quiet shelf-btn--small" onClick={onEdit}>
          Edit
        </button>
        {asking ? (
          <span className="shelf-confirm" role="group" aria-label="Confirm removing this item">
            <span>Remove it?</span>
            <button type="button" className="shelf-btn shelf-btn--danger shelf-btn--small" onClick={onDelete}>
              Yes, remove
            </button>
            <button type="button" className="shelf-btn shelf-btn--quiet shelf-btn--small" onClick={() => setAsking(false)} autoFocus>
              Keep
            </button>
          </span>
        ) : (
          <button type="button" className="shelf-btn shelf-btn--quiet shelf-btn--danger-text shelf-btn--small" onClick={() => setAsking(true)}>
            Remove
          </button>
        )}
      </div>
    </div>
  )
}
