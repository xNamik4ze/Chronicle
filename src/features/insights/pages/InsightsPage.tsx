import { useMemo, useState } from 'react'
import { monthTitle, toDateKey } from '../../../core/dateKey'
import { PageHeader } from '../../../core/PageHeader'
import { useQuery } from '../../../core/query'
import { dailyRepo } from '../../daily/repository'
import { overallStreak } from '../../daily/stats'
import { journalRepo } from '../../journal/repository'
import { shelfRepo } from '../../shelf/repository'
import { Card, Empty } from '../components/Card'
import { MoodTimeChart } from '../components/MoodTimeChart'
import { oneDecimal } from '../format'
import { EmotionCard, HabitsCard, MelodyCard, ShelfCard, WeekdayCard } from '../components/SmallCards'
import { binPoints, BUSY_HOURS, dayPoints, daysBetween, emotionMix, habitRates, overallRate, rangeOf, shelfSummary, splitByHours, topSongs, weekdayMood, type Period } from '../stats'
import '../insights.css'

interface InsightsPageProps {
  title: string
  tagline: string
  /** Incremented after importing a backup to reload data. */
  reloadToken: number
}

const PERIODS: readonly { id: Period; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'all', label: 'All time' },
]

/** Insights tab: Journal, Daily and Shelf data put side by side. Read-only. */
export function InsightsPage({ title, tagline, reloadToken }: InsightsPageProps) {
  const [period, setPeriod] = useState<Period>('month')
  const today = toDateKey()
  const data = useQuery(
    async () => {
      const [entries, routines, logs, shelf] = await Promise.all([
        journalRepo.listRange('2000-01-01', today),
        dailyRepo.listRoutines(),
        dailyRepo.listLogs(),
        shelfRepo.list(),
      ])
      return { entries, routines, logs, shelf }
    },
    [today, reloadToken],
  )

  const view = useMemo(() => {
    if (data.status !== 'ready') return null
    const { entries, routines, logs, shelf } = data.value
    const dates = [...entries.map((entry) => entry.date), ...logs.map((log) => log.date)].sort()
    const { from, to } = rangeOf(period, today, dates[0] ?? null)
    const inRange = entries.filter((entry) => entry.date >= from && entry.date <= to)
    const days = daysBetween(from, to)
    const points = dayPoints(entries, logs, days)
    const label = period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'all time'
    return {
      from,
      to,
      label,
      points: binPoints(points),
      daysShown: days.length,
      split: splitByHours(points.filter((point) => point.date <= today)),
      mix: emotionMix(inRange),
      weekday: weekdayMood(inRange),
      streak: overallStreak(logs, today),
      rate: overallRate(routines, logs, from, to, today),
      habits: habitRates(routines, logs, from, to, today),
      songs: topSongs(inRange),
      shelf: shelfSummary(shelf, from, to),
      hasAny: inRange.length > 0 || logs.some((log) => log.date >= from && log.date <= to),
    }
  }, [data, period, today])

  const now = new Date()
  const chartHint = period === 'month' ? monthTitle(now.getFullYear(), now.getMonth()) : period === 'week' ? 'This week' : `All time · ${view?.daysShown ?? 0} days`

  return (
    <div className="page ins">
      <PageHeader title={title} tagline={tagline}>
        <div className="ins__switch" role="group" aria-label="Period">
          {PERIODS.map((item) => (
            <button key={item.id} type="button" aria-pressed={period === item.id} onClick={() => setPeriod(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </PageHeader>
      {data.status === 'error' && <p className="ins__error">Could not load data.</p>}
      {view && (
        <div className="ins__grid">
          <Card title="Mood & time" hint={chartHint} className="ins__wide">
            <div className="mtlegend">
              <span>
                <i className="mtlegend__bar" />
                Hours on routines
              </span>
              <span>
                <i className="mtlegend__line" />
                Mood score
              </span>
            </div>
            {view.hasAny ? <MoodTimeChart points={view.points} /> : <Empty>Nothing logged in this period yet.</Empty>}
            <p className="ins__note">
              <span aria-hidden="true">★</span>
              <span>
                {view.split ? (
                  <>
                    <b>
                      On days you logged {BUSY_HOURS}h or more, your mood averaged {oneDecimal(view.split.busy)} — vs {oneDecimal(view.split.light)} on lighter days.
                    </b>
                    <small>
                      Based on {view.split.busyDays} busy and {view.split.lightDays} lighter days. A pattern, not proof: good days may also make you study more.
                    </small>
                  </>
                ) : (
                  <>
                    <b>Not enough days yet to compare mood with time.</b>
                    <small>Needs at least 3 busy ({BUSY_HOURS}h+) and 3 lighter days with a journal entry.</small>
                  </>
                )}
              </span>
            </p>
          </Card>
          <EmotionCard mix={view.mix} />
          <WeekdayCard averages={view.weekday} />
          <HabitsCard streak={view.streak} rate={view.rate} routines={view.habits} />
          <MelodyCard songs={view.songs} />
          <ShelfCard summary={view.shelf} label={view.label} />
        </div>
      )}
    </div>
  )
}
