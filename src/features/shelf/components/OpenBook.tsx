import { useEffect, useState } from 'react'
import { progressOf, SHAPE_LABEL, shapeOf, shortDate, STATUS_LABELS } from '../look'
import type { ShelfItem } from '../types'
import { Cover } from './Detail'

interface OpenBookProps {
  item: ShelfItem | null
  isEmpty: boolean
  onOpenDetails: () => void
}

/** Both pages of the open book share one outline; the right page is the left one mirrored. */
const PAGE = 'M200 118 Q110 94 14 100 L14 32 C60 2 150 8 200 38 Z'
const MIRROR = 'translate(400 0) scale(-1 1)'

/** The NOW OPEN decoration at the bottom centre: an open book. Pressing it lifts a board over the middle of the wheel with the selected item's details. */
export function OpenBook({ item, isEmpty, onOpenDetails }: OpenBookProps) {
  const [open, setOpen] = useState(false)
  const shown = open && item !== null

  useEffect(() => {
    if (!shown) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown])

  const shape = item ? shapeOf(item) : null
  const progress = shape ? progressOf(shape) : null
  const ratio = item ? (item.total > 0 ? Math.min(1, item.current / item.total) : item.status === 'done' ? 1 : 0) : 0
  const detail = item && progress && item.total > 0 ? `${Math.round(ratio * 100)}% · ${progress.total} ${item.current}/${item.total}` : item ? STATUS_LABELS[item.kind][item.status] : ''
  const dates = item ? [item.startedOn && `Started ${shortDate(item.startedOn)}`, item.finishedOn && `Finished ${shortDate(item.finishedOn)}`].filter(Boolean).join(' · ') : ''

  return (
    <section className="hub" aria-label="Now open">
      <svg className="hub__book" viewBox="0 0 400 140" aria-hidden="true">
        <defs>
          <linearGradient id="book-page" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1f2a68" />
            <stop offset="1" stopColor="#0d1445" />
          </linearGradient>
          <linearGradient id="book-cover" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#6e5420" />
            <stop offset="0.5" stopColor="#ecd48f" />
            <stop offset="1" stopColor="#6e5420" />
          </linearGradient>
        </defs>
        {/* The cover seen from the front, its thickness, and the stack of page edges. */}
        <path d="M2 102 Q200 150 398 102 L398 114 Q200 164 2 114 Z" fill="#0b1138" stroke="url(#book-cover)" strokeWidth="1.8" />
        <path d="M9 108 Q200 152 391 108" fill="none" stroke="#cdb67a" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="1 5" strokeLinecap="round" />
        <path d="M9 101 Q200 142 391 101" fill="none" stroke="#cdb67a" strokeOpacity="0.5" strokeWidth="1" />
        <path d="M14 106 Q200 146 386 106" fill="none" stroke="#cdb67a" strokeOpacity="0.28" strokeWidth="1" />
        {[0, 1].map((side) => (
          <g key={side} transform={side ? MIRROR : undefined}>
            <path d={PAGE} fill="url(#book-page)" stroke="#e0cc92" strokeWidth="1.6" strokeLinejoin="round" />
            {/* An inner frame, a few ruled lines and a small flourish in the corner of each page. */}
            <path d={PAGE} fill="none" stroke="#e0cc92" strokeOpacity="0.4" strokeWidth="1" transform="translate(107 66) scale(0.9) translate(-107 -66)" />
            <path d="M34 50 Q100 40 178 62 M34 66 Q100 56 178 78 M34 82 Q100 74 178 94" fill="none" stroke="#e0cc92" strokeOpacity="0.14" strokeWidth="1" />
            <path d="M28 92 Q38 80 50 88 Q42 94 34 90" fill="none" stroke="#e0cc92" strokeOpacity="0.6" strokeWidth="1" strokeLinecap="round" />
            <path d="M176 26 Q166 14 150 20 M168 24 Q160 20 154 25" fill="none" stroke="#e0cc92" strokeOpacity="0.65" strokeWidth="1" strokeLinecap="round" />
            <circle cx="40" cy="42" r="1.4" fill="#f6dc8e" opacity="0.8" />
            <circle cx="22" cy="58" r="1" fill="#f6dc8e" opacity="0.6" />
          </g>
        ))}
        <path d="M200 38 L200 118" stroke="#f1dfa2" strokeWidth="1.8" />
        <path className="hub__gem" d="M200 24 L206 33 L200 42 L194 33 Z" fill="#f6dc8e" stroke="#7a5a1a" strokeWidth="0.8" />
      </svg>

      <button type="button" className="hub__press" disabled={item === null} aria-expanded={shown} aria-label={item ? `Show details of ${item.title}` : 'Now open: nothing selected'} onClick={() => setOpen((current) => !current)}>
        <span className="hub__label">Now open</span>
        {item ? (
          <>
            <b className="hub__name">{item.title}</b>
            <small className="hub__hint">{shown ? 'Tap to close' : 'Tap the book for details'}</small>
          </>
        ) : (
          <small className="hub__hint">{isEmpty ? 'Your shelf is empty. Press + at the end of a shelf.' : 'Pick a spine to open it here.'}</small>
        )}
      </button>

      {shown && item && (
        <div className="hub__panel" role="dialog" aria-label={`Details of ${item.title}`}>
          <button type="button" className="hub__close" aria-label="Close" onClick={() => setOpen(false)}>
            ×
          </button>
          <div className="hub__cover" aria-hidden="true">
            <Cover key={item.id} item={item} />
          </div>
          <div className="hub__body">
            <h2 className="hub__title" title={item.title}>
              {item.title}
            </h2>
            <p className="hub__by">{[item.creator, shape ? SHAPE_LABEL[shape] : ''].filter(Boolean).join(' · ')}</p>
            <p className="hub__detail">{detail}</p>
            <span className="hub__bar" aria-hidden="true">
              <i style={{ width: `${Math.round(ratio * 100)}%` }} />
            </span>
            <span className="hub__stars" role="img" aria-label={item.rating > 0 ? `${item.rating} of 5 stars` : 'Not rated'}>
              {[1, 2, 3, 4, 5].map((n) => (
                <i key={n} data-on={n <= item.rating} aria-hidden="true">
                  ★
                </i>
              ))}
            </span>
            {dates && <p className="hub__dates">{dates}</p>}
            <button type="button" className="hub__more" onClick={onOpenDetails}>
              Open details
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
