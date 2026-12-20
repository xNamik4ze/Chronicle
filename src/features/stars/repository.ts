import { apiFetch } from '../../core/api'
import { notifyDataChanged } from '../../core/query'
import type { NewStar, Star } from './types'

/** All Stars tab reads and writes go through here. */
export const starsRepo = {
  list(): Promise<Star[]> {
    return apiFetch<Star[]>('/api/stars')
  },

  async add(star: NewStar): Promise<Star> {
    const created = await apiFetch<Star>('/api/stars', { method: 'POST', body: JSON.stringify(star) })
    notifyDataChanged()
    return created
  },

  /** Counts one reading of a star. */
  async open(id: string): Promise<void> {
    await apiFetch<Star>(`/api/stars/${encodeURIComponent(id)}/open`, { method: 'POST', body: '{}' })
    notifyDataChanged()
  },

  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/api/stars/${encodeURIComponent(id)}`, { method: 'DELETE' })
    notifyDataChanged()
  },
}
