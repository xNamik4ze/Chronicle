import { WEEKDAY_SHORT } from '../../../core/dateKey'
import { Spine } from '../../shelf/components/Spine'
import { oneDecimal } from '../format'
import type { ShelfSummary } from '../stats'
import { Card, Empty } from './Card'

const EMOTION_TONES = ['#f0d58f', '#9aa0e6', '#c79ad6', '#e6a84f', '#7fc6c0', '#d98c8c']

/** How often each emote was picked. */
export function EmotionCard({ mix }: { mix: { emoji: string; label: string; count: number }[] }) {
  const shown = mix.slice(0, 6)
  const top = shown[0]?.count ?? 1
  const total = mix.reduce((sum, item) => sum + item.count, 0)
  return (
    <Card title="Emotion mix" hint={`${total} ${total === 1 ? 'entry' : 'entries'}`}>
      {shown.length === 0 ? (
        <Empty>No journal entries in this period.</Empty>
      ) : (
        <ul className="emix">
          {shown.map((item, index) => (
            <li key={item.emoji} style={{ ['--i' as string]: index }}>
              <span className="emix__emoji">{item.emoji}</span>
              <span className="emix__name">{item.label}</span>
              <span className="emix__track">
                <i style={{ width: `${(item.count / top) * 100}%`, background: `linear-gradient(90deg, ${EMOTION_TONES[index % EMOTION_TONES.length]}88, ${EMOTION_TONES[index % EMOTION_TONES.length]})` }} />
              </span>
              <b>{item.count}</b>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Average mood by weekday. */
export function WeekdayCard({ averages }: { averages: (number | null)[] }) {
  const known = averages.filter((value): value is number => value !== null)
  const overall = known.length > 0 ? known.reduce((sum, value) => sum + value, 0) / known.length : null
  return (
    <Card title="Mood by weekday" hint="average score">
      {overall === null ? (
        <Empty>No journal entries in this period.</Empty>
      ) : (
        <div className="wdchart">
          <div className="wdchart__plot">
            <i className="wdchart__avg" style={{ bottom: `${(overall / 10) * 100}%` }}>
              <span>avg</span>
            </i>
            {averages.map((value, index) => (
              <div key={WEEKDAY_SHORT[index]} className="wdchart__bar" style={{ ['--i' as string]: index }}>
                {value !== null && <i style={{ height: `${(value / 10) * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="wdchart__labels">
            {averages.map((value, index) => (
              <div key={WEEKDAY_SHORT[index]}>
                <span>{WEEKDAY_SHORT[index]}</span>
                <b>{value === null ? '–' : oneDecimal(value)}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

const RING = 26
const CIRC = 2 * Math.PI * RING

/** Streak, completion rate and the best routines as rings. */
export function HabitsCard({ streak, rate, routines }: { streak: number; rate: number | null; routines: { id: string; name: string; rate: number }[] }) {
  return (
    <Card title="Habits">
      <div className="hab__top">
        <div>
          <b>{streak}</b>
          <span>day streak</span>
        </div>
        <i aria-hidden="true" />
        <div>
          <b>{rate === null ? '–' : `${Math.round(rate * 100)}%`}</b>
          <span>routines done</span>
        </div>
      </div>
      {routines.length === 0 ? (
        <Empty>Add routines in Daily to see them here.</Empty>
      ) : (
        <ul className="hab__rings">
          {routines.slice(0, 3).map((routine, index) => (
            <li key={routine.id} style={{ ['--i' as string]: index }}>
              <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
                <circle cx="32" cy="32" r={RING} className="hab__bg" />
                <circle cx="32" cy="32" r={RING} className="hab__fg" strokeDasharray={`${CIRC * routine.rate} ${CIRC}`} transform="rotate(-90 32 32)" />
                <text x="32" y="36" textAnchor="middle">
                  {Math.round(routine.rate * 100)}%
                </text>
              </svg>
              <span title={routine.name}>{routine.name}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Songs chosen most often. */
export function MelodyCard({ songs }: { songs: { title: string; artist: string; count: number; emoji: string }[] }) {
  return (
    <Card title="Melody of the day" hint="most chosen">
      {songs.length === 0 ? (
        <Empty>No songs chosen in this period.</Empty>
      ) : (
        <ol className="mel">
          {songs.map((song, index) => (
            <li key={`${song.title}|${song.artist}`}>
              <span className="mel__rank">{index + 1}</span>
              <div>
                <b lang="und">{song.title}</b>
                {song.artist && <small>{song.artist}</small>}
              </div>
              <span className="mel__emoji">{song.emoji}</span>
              <em>{song.count}×</em>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function noop() {}

/** Finished books and films, with a small shelf of their spines. */
export function ShelfCard({ summary, label }: { summary: ShelfSummary; label: string }) {
  const shown = summary.finished.slice(0, 4)
  return (
    <Card title={`Shelf ${label}`}>
      <div className="shl__tiles">
        <div>
          <b>{summary.books}</b>
          <span>{summary.books === 1 ? 'book finished' : 'books finished'}</span>
        </div>
        <div>
          <b>{summary.films}</b>
          <span>{summary.films === 1 ? 'film watched' : 'films watched'}</span>
        </div>
        <div>
          <b>{summary.rating === null ? '–' : oneDecimal(summary.rating)}</b>
          <span>average ★</span>
        </div>
      </div>
      <div className="shl__shelf" aria-hidden="true">
        {shown.length === 0 ? <small>Nothing finished yet</small> : shown.map((item) => <Spine key={item.id} item={item} selected={false} onSelect={noop} />)}
        <i />
      </div>
      <p className="shl__line">
        {summary.best && (
          <>
            Best-rated: <b>{summary.best.title}</b>
          </>
        )}
        {summary.best && summary.current && ' · '}
        {summary.current && (
          <>
            Now: <b>{summary.current.title}</b>
          </>
        )}
        {!summary.best && !summary.current && 'Rate finished items to see your favourite.'}
      </p>
    </Card>
  )
}
