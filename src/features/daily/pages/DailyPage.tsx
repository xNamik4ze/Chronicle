import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../../../core/api";
import {
  addDays,
  formatChineseDate,
  formatLongDate,
  monthRange,
  monthTitle,
  toDateKey,
  type DateKey,
} from "../../../core/dateKey";
import { PageHeader } from "../../../core/PageHeader";
import { useQuery } from "../../../core/query";
import { GoalsCard } from "../components/GoalsCard";
import { HeatCalendar } from "../components/HeatCalendar";
import { InsightsCard } from "../components/InsightsCard";
import { RoutinePanel } from "../components/RoutinePanel";
import { SideQuestsCard } from "../components/SideQuestsCard";
import { WeekChart } from "../components/StatsColumn";
import { dailyRepo } from "../repository";
import { overallStreak, totalSecondsBetween, totalsByDate } from "../stats";
import type { Routine } from "../types";

interface DailyPageProps {
  title: string;
  tagline: string;
  /** Incremented after importing a backup to reload data. */
  reloadToken: number;
}

/** Daily tab page: calendar, routines, stats, goals and side quests. */
export function DailyPage({ title, tagline, reloadToken }: DailyPageProps) {
  const [today, setToday] = useState<DateKey>(() => toDateKey());
  const [selected, setSelected] = useState<DateKey>(today);
  const [monthView, setMonthView] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [error, setError] = useState<string | null>(null);

  // Keeps "today" correct if the app stays open past midnight when returning to the tab.
  useEffect(() => {
    const refresh = () => setToday(toDateKey());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const routinesQuery = useQuery(() => dailyRepo.listRoutines(), [reloadToken]);
  const logsQuery = useQuery(() => dailyRepo.listLogs(), [reloadToken]);
  const goalsQuery = useQuery(() => dailyRepo.listGoals(), [reloadToken]);
  const questsQuery = useQuery(
    () => dailyRepo.listQuests(selected),
    [selected, reloadToken],
  );
  const loaded =
    routinesQuery.status === "ready" &&
    logsQuery.status === "ready" &&
    goalsQuery.status === "ready";
  const goals = goalsQuery.status === "ready" ? goalsQuery.value : [];
  // If the selected day's side quests arrive late, show empty instead of blocking the page.
  const quests = questsQuery.status === "ready" ? questsQuery.value : [];
  const routines = routinesQuery.status === "ready" ? routinesQuery.value : [];
  const logs = useMemo(
    () => (logsQuery.status === "ready" ? logsQuery.value : []),
    [logsQuery],
  );
  const failed =
    routinesQuery.status === "error" ||
    logsQuery.status === "error" ||
    goalsQuery.status === "error";

  const totals = useMemo(() => totalsByDate(logs), [logs]);
  const { from, to } = monthRange(monthView.year, monthView.month);
  const monthSeconds = useMemo(
    () => totalSecondsBetween(logs, from, to),
    [logs, from, to],
  );
  const streak = useMemo(() => overallStreak(logs, today), [logs, today]);

  /** Run a write; on error show a message instead of failing silently. */
  const run = useCallback(async (action: () => Promise<void>) => {
    try {
      await action();
      setError(null);
    } catch (cause) {
      console.error(cause);
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Something went wrong. Please try again.",
      );
    }
  }, []);

  function selectDate(date: DateKey) {
    setSelected(date);
    const [year, month] = date.split("-").map(Number);
    setMonthView({ year, month: month - 1 });
  }

  function changeMonth(delta: number) {
    setMonthView((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  function goToToday() {
    const now = toDateKey();
    setToday(now);
    selectDate(now);
  }

  return (
    <div className="daily">
      <PageHeader title={title} tagline={tagline}>
        <div className="datestamp">
          <p className="datestamp__en">{formatLongDate(selected)}</p>
          <p className="datestamp__zh" lang="zh-Hans">
            {formatChineseDate(selected)}
          </p>
        </div>
      </PageHeader>

      {failed && (
        <p className="daily__error daily__error--wide" role="alert">
          Could not load your routines. Check that the terminal running the app
          is still open.
        </p>
      )}

      {loaded && (
        <>
          <div className="daily__left">
            <RoutinePanel
              routines={routines}
              logs={logs}
              date={selected}
              today={today}
              onSetTime={(id, seconds) =>
                void run(() => dailyRepo.setTime(id, selected, seconds))
              }
              onInvalidTime={() =>
                setError("Enter whole numbers only, up to 24 hours in total.")
              }
              onAdd={(name, period) =>
                run(() =>
                  dailyRepo
                    .addRoutine(name, period.startOn, period.endOn)
                    .then(() => undefined),
                )
              }
              onRename={(id, name) =>
                run(() => dailyRepo.changeRoutine(id, { name }))
              }
              onChangePeriod={(id, period) =>
                run(() => dailyRepo.changeRoutine(id, period))
              }
              onRemove={(routine: Routine) => {
                if (
                  window.confirm(
                    `Delete "${routine.name}" and all the time recorded for it? This cannot be undone.`,
                  )
                ) {
                  void run(() => dailyRepo.removeRoutine(routine.id));
                }
              }}
            />
            {error && (
              <p className="daily__error" role="alert">
                {error}
              </p>
            )}

            <SideQuestsCard
              date={selected}
              quests={quests}
              onAdd={(text) => run(() => dailyRepo.addQuest(selected, text))}
              onChange={(id, text) =>
                void run(() => dailyRepo.changeQuest(id, text))
              }
              onRemove={(quest) =>
                void run(() => dailyRepo.removeQuest(quest.id))
              }
            />
          </div>

          <HeatCalendar
            year={monthView.year}
            month={monthView.month}
            today={today}
            selected={selected}
            totals={totals}
            onSelect={selectDate}
            onMonthChange={changeMonth}
            onToday={goToToday}
          />

          <div className="daily__stats">
            <WeekChart
              routines={routines}
              logs={logs}
              today={today}
              selected={selected}
              onSelect={selectDate}
              onWeekChange={(delta) => selectDate(addDays(selected, delta * 7))}
            />
          </div>

          <div className="daily__insights-slot">
            <InsightsCard
              monthLabel={monthTitle(monthView.year, monthView.month)}
              from={from}
              to={to}
              routines={routines}
              logs={logs}
              streak={streak}
              monthSeconds={monthSeconds}
            >
              <GoalsCard
                goals={goals}
                today={today}
                onAdd={(title) => run(() => dailyRepo.addGoal(title))}
                onRename={(id, title) =>
                  void run(() => dailyRepo.changeGoal(id, { title }))
                }
                onStatus={(id, status) =>
                  void run(() =>
                    dailyRepo.changeGoal(id, {
                      status,
                      closedOn: status === "ongoing" ? null : today,
                    }),
                  )
                }
                onRemove={(goal) => {
                  if (
                    window.confirm(
                      `Delete the goal "${goal.title}"? This cannot be undone.`,
                    )
                  ) {
                    void run(() => dailyRepo.removeGoal(goal.id));
                  }
                }}
              />
            </InsightsCard>
          </div>
        </>
      )}
    </div>
  );
}
