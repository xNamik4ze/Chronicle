import { apiFetch } from '../../core/api'
import type { DateKey } from '../../core/dateKey'
import { notifyDataChanged } from '../../core/query'
import type { Goal, GoalStatus, Routine, RoutineChanges, RoutineLog, SideQuest } from './types'

/** All Daily tab reads and writes go through here. Components do not call `fetch` directly. */
export const dailyRepo = {
  listRoutines(): Promise<Routine[]> {
    return apiFetch<Routine[]>('/api/daily/routines')
  },

  /** All logged time, every day. Small data, so read once and compute in the UI. */
  listLogs(): Promise<RoutineLog[]> {
    return apiFetch<RoutineLog[]>('/api/daily/logs')
  },

  async addRoutine(name: string, startOn: DateKey, endOn: DateKey | null): Promise<Routine> {
    const routine = await apiFetch<Routine>('/api/daily/routines', {
      method: 'POST',
      body: JSON.stringify({ name, startOn, endOn }),
    })
    notifyDataChanged()
    return routine
  },

  /** Rename and/or change the active period. `endOn: null` means open-ended. */
  async changeRoutine(id: string, changes: RoutineChanges): Promise<void> {
    await apiFetch<Routine>(`/api/daily/routines/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    })
    notifyDataChanged()
  },

  async removeRoutine(id: string): Promise<void> {
    await apiFetch<void>(`/api/daily/routines/${encodeURIComponent(id)}`, { method: 'DELETE' })
    notifyDataChanged()
  },

  /** Set the time done for a routine on a day. 0 deletes it. */
  async setTime(routineId: string, date: DateKey, seconds: number): Promise<void> {
    await apiFetch<void>(`/api/daily/logs/${encodeURIComponent(routineId)}/${date}`, {
      method: 'PUT',
      body: JSON.stringify({ seconds }),
    })
    notifyDataChanged()
  },

  listGoals(): Promise<Goal[]> {
    return apiFetch<Goal[]>('/api/daily/goals')
  },

  async addGoal(title: string): Promise<void> {
    await apiFetch<Goal>('/api/daily/goals', { method: 'POST', body: JSON.stringify({ title }) })
    notifyDataChanged()
  },

  async changeGoal(id: string, changes: { title?: string; status?: GoalStatus; closedOn?: string | null }): Promise<void> {
    await apiFetch<Goal>(`/api/daily/goals/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) })
    notifyDataChanged()
  },

  async removeGoal(id: string): Promise<void> {
    await apiFetch<void>(`/api/daily/goals/${encodeURIComponent(id)}`, { method: 'DELETE' })
    notifyDataChanged()
  },

  listQuests(date: DateKey): Promise<SideQuest[]> {
    return apiFetch<SideQuest[]>(`/api/daily/quests/${date}`)
  },

  async addQuest(date: DateKey, text: string): Promise<void> {
    await apiFetch<SideQuest>('/api/daily/quests', { method: 'POST', body: JSON.stringify({ date, text }) })
    notifyDataChanged()
  },

  async changeQuest(id: string, text: string): Promise<void> {
    await apiFetch<SideQuest>(`/api/daily/quests/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ text }) })
    notifyDataChanged()
  },

  async removeQuest(id: string): Promise<void> {
    await apiFetch<void>(`/api/daily/quests/${encodeURIComponent(id)}`, { method: 'DELETE' })
    notifyDataChanged()
  },
}
