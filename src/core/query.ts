import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/**
 * Reads data from the server and re-reads it when data changes.
 * Replaces Dexie's `useLiveQuery`: the server pushes nothing, so every successful write
 * (save, delete, import) calls `notifyDataChanged()` to refetch all visible queries.
 */

let version = 0
const listeners = new Set<() => void>()

/** Signals that data changed so all active queries refetch. */
export function notifyDataChanged(): void {
  version++
  listeners.forEach((listener) => listener())
}

/** Subscribes to data-change notifications; returns an unsubscribe function. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Loading, error or ready state of a query. */
export type QueryState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; value: T }

/**
 * Runs `query` and refetches on data changes. A change in `deps` (new day, new month) starts a new query
 * and returns to `loading`, never showing the previous query's data. A plain refetch keeps the old
 * value until the new one arrives, so the UI does not flicker.
 */
export function useQuery<T>(query: () => Promise<T>, deps: readonly unknown[]): QueryState<T> {
  const dataVersion = useSyncExternalStore(subscribe, () => version)
  const key = JSON.stringify(deps)
  const queryRef = useRef(query)
  const [result, setResult] = useState<{ key: string; state: QueryState<T> } | null>(null)

  useEffect(() => {
    queryRef.current = query
  })

  useEffect(() => {
    let active = true
    queryRef.current().then(
      (value) => {
        if (active) setResult({ key, state: { status: 'ready', value } })
      },
      (error: unknown) => {
        if (active) setResult({ key, state: { status: 'error', error } })
      },
    )
    return () => {
      active = false
    }
  }, [key, dataVersion])

  return result !== null && result.key === key ? result.state : { status: 'loading' }
}
