import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../../../core/api'
import { PageHeader } from '../../../core/PageHeader'
import { useQuery } from '../../../core/query'
import { CornerPanels } from '../components/CornerPanels'
import { Detail } from '../components/Detail'
import { Drawer } from '../components/Drawer'
import { ItemForm } from '../components/ItemForm'
import { OpenBook } from '../components/OpenBook'
import { OrbitShelves, type OrbitShelf } from '../components/OrbitShelves'
import { averageRating, groupBySeries, KIND_PLURAL, SHELVES } from '../look'
import { ARCS } from '../orbit'
import { shelfRepo } from '../repository'
import { matchesQuery, relatedIds } from '../related'
import { normalizeFormat } from '../schema'
import type { NewShelfItem, ShelfFormat, ShelfItem, ShelfItemChanges, ShelfKind, ShelfStatus } from '../types'
import '../shelf.css'

interface ShelfPageProps {
  title: string
  tagline: string
  /** Incremented after importing a backup to reload data. */
  reloadToken: number
}

type Filter = 'all' | ShelfKind
type FormState = null | { mode: 'add'; status: ShelfStatus; kind: ShelfKind; format?: ShelfFormat } | { mode: 'edit'; id: string }

const FILTERS: readonly Filter[] = ['all', 'book', 'film']
const FILTER_KEY = 'chronicle.shelfFilter'

/** Read the saved filter from localStorage, defaulting to all. */
function readFilter(): Filter {
  try {
    const stored = localStorage.getItem(FILTER_KEY)
    return FILTERS.find((value) => value === stored) ?? 'all'
  } catch {
    return 'all'
  }
}

/** Shelves filled by a rule instead of a status: five-star favourites, things finished in an earlier year, and a spare one still to be named. */
const DERIVED: Record<string, { title: string; count: (n: number) => string; has: (item: ShelfItem) => boolean }> = {
  favorites: { title: 'Favorites', count: (n) => `${n} loved`, has: (item) => item.rating === 5 },
  // A spare shelf on the outer ring that waits for a name and a rule.
  spare: { title: 'Unnamed shelf', count: () => 'to be named', has: () => false },
  archive: {
    title: 'Archive',
    count: (n) => `${n} kept`,
    has: (item) => item.status === 'done' && item.finishedOn !== null && Number(item.finishedOn.slice(0, 4)) < new Date().getFullYear(),
  },
}

/** Shelf tab page: filter, the orbital shelves around the moon, the NOW OPEN card, and the add/edit drawer. */
export function ShelfPage({ title, tagline, reloadToken }: ShelfPageProps) {
  const [filter, setFilter] = useState<Filter>(readFilter)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [notesOpen, setNotesOpen] = useState(false)

  const query = useQuery(() => shelfRepo.list(), [reloadToken])
  const items = useMemo<ShelfItem[]>(() => (query.status === 'ready' ? query.value : []), [query])
  const visible = useMemo(() => items.filter((item) => filter === 'all' || item.kind === filter), [items, filter])
  const selected = items.find((item) => item.id === selectedId) ?? null
  const seriesOptions = useMemo(() => [...new Set(items.map((item) => item.series).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [items])
  const siblings = useMemo(
    () => (selected?.series ? items.filter((item) => item.id !== selected.id && item.series.toLowerCase() === selected.series.toLowerCase()) : []),
    [items, selected],
  )

  const closeDrawer = useCallback(() => {
    setForm(null)
    setNotesOpen(false)
  }, [])

  function chooseFilter(next: Filter) {
    setFilter(next)
    try {
      localStorage.setItem(FILTER_KEY, next)
    } catch {
      // If saving fails, ignore it; the filter still changes normally.
    }
  }

  function select(id: string) {
    setSelectedId(id)
    setForm(null)
    setError(null)
  }

  /** Clicking the selected item again lowers it. */
  function toggle(id: string) {
    if (id === selectedId && !form) {
      setSelectedId(null)
      return
    }
    select(id)
  }

  // The raised item lowers when clicking elsewhere (outside spines, the NOW OPEN card and the drawer) or pressing Esc.
  useEffect(() => {
    if (selectedId === null) return
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('.spine, .hub, .shelf__drawer, .shelf__tools, .shelf__scrim, .orbit__plus, .orbit__slider, .orbit__spin, .shelf__search, .corner')) return
      setSelectedId(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !form && !notesOpen) setSelectedId(null)
    }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedId, form, notesOpen])

  async function run(action: () => Promise<void>, failure: string) {
    try {
      await action()
      setError(null)
    } catch (cause) {
      setError(errorMessage(cause, failure))
    }
  }

  const change = (item: ShelfItem, changes: ShelfItemChanges) => run(() => shelfRepo.change(item.id, changes), 'Could not save that change.')

  async function submit(data: NewShelfItem) {
    if (form?.mode === 'edit') {
      const id = form.id
      await run(async () => {
        await shelfRepo.change(id, data)
        setForm(null)
      }, 'Could not save that change.')
      return
    }
    await run(async () => {
      const created = await shelfRepo.add(data)
      setSelectedId(created.id)
      setForm(null)
    }, 'Could not add that item.')
  }

  const editing = form?.mode === 'edit' ? (items.find((item) => item.id === form.id) ?? null) : null
  const addKind: ShelfKind = filter === 'all' ? 'book' : filter

  // Glowing spines: a search lights every match (and dims the rest); otherwise the open item lights what is tied to it.
  const searching = search.trim() !== ''
  const litList = useMemo(() => {
    if (searching) return items.filter((item) => matchesQuery(item, search)).map((item) => item.id)
    if (selected) {
      const related = relatedIds(items, selected)
      return related.length > 1 ? related : []
    }
    return []
  }, [items, search, searching, selected])
  const litIds = useMemo(() => new Set(litList), [litList])
  const lineLabel = searching ? `${litList.length} ${litList.length === 1 ? 'match' : 'matches'}` : `${litList.length} connected items`

  // The shelves of the wheel: the six main ones plus the two derived ones that wait below the horizon.
  const shelves = useMemo<OrbitShelf[]>(
    () =>
      ARCS.map((arc) => {
        const spec = SHELVES.find((entry) => entry.id === arc.id)
        if (!spec) {
          const derived = DERIVED[arc.id]
          const here = visible.filter(derived.has)
          return { arc, title: derived.title, count: derived.count(here.length), items: groupBySeries(here).flat(), off: false, canAdd: false }
        }
        const off = spec.kind !== undefined && filter !== 'all' && filter !== spec.kind
        const here = visible.filter((item) => item.status === spec.status && (!spec.formats || spec.formats.includes(normalizeFormat(item.kind, item.format))))
        const average = spec.status === 'done' ? averageRating(here) : null
        const count = spec.count(here.length)
        return { arc, title: spec.title, count: average === null ? count : `${count} · ★ ${average.toFixed(1)}`, items: off ? [] : groupBySeries(here).flat(), off, canAdd: true }
      }),
    [visible, filter],
  )
  const stats = useMemo(
    () => ({
      current: visible.filter((item) => item.status === 'active').length,
      saved: visible.filter((item) => item.status === 'want').length,
      done: visible.filter((item) => item.status === 'done').length,
    }),
    [visible],
  )

  const drawerOpen = form !== null || notesOpen

  return (
    <main className="page shelf">
      <PageHeader title={title} tagline={tagline}>
        <div className="shelf__tools">
          <div className="shelf__filter" role="group" aria-label="Show">
            {FILTERS.map((value) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => chooseFilter(value)}>
                {value === 'all' ? 'All' : KIND_PLURAL[value]}
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      {query.status === 'error' && (
        <p className="shelf-error shelf__error" role="alert">
          Could not load your shelf. Check that the terminal running the app is still open.
        </p>
      )}

      <OrbitShelves
        shelves={shelves}
        selectedId={selectedId}
        litIds={litIds}
        dimUnlit={searching}
        stats={stats}
        lines={{ ids: litList, anchorId: selectedId, label: lineLabel }}
        onSelect={toggle}
        onAdd={(shelfId) => {
          const spec = SHELVES.find((entry) => entry.id === shelfId)
          if (!spec) return
          setForm({ mode: 'add', status: spec.status, kind: spec.kind ?? addKind, format: spec.formats?.[0] })
          setNotesOpen(false)
          setError(null)
        }}
        hub={<OpenBook item={selected} isEmpty={items.length === 0} onOpenDetails={() => selected && setNotesOpen(true)} />}
      >
        <CornerPanels items={visible} selected={selected} onChange={(changes) => selected && void change(selected, changes)} onOpenDetails={() => selected && setNotesOpen(true)} />
        <label className="shelf__search">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="m13 13 4 4" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={search}
            placeholder="Mood, title or series…"
            aria-label="Search the shelf"
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSearch('')
            }}
          />
          {searching && (
            <button type="button" className="shelf__search-clear" onClick={() => setSearch('')} aria-label="Clear search">
              ×
            </button>
          )}
        </label>
      </OrbitShelves>

      <Drawer open={drawerOpen} onClose={closeDrawer}>
        {form ? (
          <ItemForm
            key={form.mode === 'edit' ? form.id : `add-${form.status}-${form.format ?? form.kind}`}
            item={editing ?? undefined}
            initialStatus={form.mode === 'add' ? form.status : 'want'}
            initialKind={form.mode === 'add' ? form.kind : addKind}
            initialFormat={form.mode === 'add' ? form.format : undefined}
            seriesOptions={seriesOptions}
            error={error}
            onSubmit={submit}
            onCancel={closeDrawer}
          />
        ) : selected ? (
          <>
            <Detail
              key={selected.id}
              item={selected}
              siblings={siblings}
              onSelect={select}
              onChange={(changes) => void change(selected, changes)}
              onEdit={() => {
                setForm({ mode: 'edit', id: selected.id })
                setError(null)
              }}
              onDelete={() =>
                void run(async () => {
                  await shelfRepo.remove(selected.id)
                  setSelectedId(null)
                  setNotesOpen(false)
                }, 'Could not remove that item.')
              }
            />
            {error && (
              <p className="shelf-error" role="alert">
                {error}
              </p>
            )}
          </>
        ) : null}
      </Drawer>
    </main>
  )
}
