import { apiFetch } from '../../core/api'
import { notifyDataChanged } from '../../core/query'
import type { NewShelfItem, ShelfItem, ShelfItemChanges } from './types'

/** All Shelf tab reads and writes go through here. */
export const shelfRepo = {
  list(): Promise<ShelfItem[]> {
    return apiFetch<ShelfItem[]>('/api/shelf')
  },

  async add(item: NewShelfItem): Promise<ShelfItem> {
    const created = await apiFetch<ShelfItem>('/api/shelf', { method: 'POST', body: JSON.stringify(item) })
    notifyDataChanged()
    return created
  },

  async change(id: string, changes: ShelfItemChanges): Promise<void> {
    await apiFetch<ShelfItem>(`/api/shelf/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) })
    notifyDataChanged()
  },

  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/api/shelf/${encodeURIComponent(id)}`, { method: 'DELETE' })
    notifyDataChanged()
  },
}
