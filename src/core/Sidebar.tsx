import type { KeyboardEvent } from 'react'
import type { ModuleId, ModuleInfo } from '../modules'
import logoUrl from '../assets/ornaments/pin.svg'

/** Props for `Sidebar`. */
interface SidebarProps {
  modules: readonly ModuleInfo[]
  active: ModuleId
  /** `true`: the bar widens over the content. `false`: icon strip only. */
  expanded: boolean
  onSelect: (id: ModuleId) => void
  onToggle: () => void
}

/**
 * Vertical tab bar on the left. The icon strip keeps a fixed width; when expanded it overlays the content
 * (nothing is pushed aside) and collapses on tab select, outside click or Esc.
 */
export function Sidebar({ modules, active, expanded, onSelect, onToggle }: SidebarProps) {
  // Up/Down arrows move between tabs, wrapping around.
  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const index = modules.findIndex((item) => item.id === active)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = modules[(index + step + modules.length) % modules.length]
    onSelect(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }

  return (
    <aside className="sidebar" data-expanded={expanded}>
      <div className="sidebar__top">
        <button
          type="button"
          className="sidebar__toggle"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
            <path d="M9.5 4.5v15" />
          </svg>
        </button>
        <span className="sidebar__brand">Chronicle</span>
      </div>

      <nav
        className="sidebar__tabs"
        role="tablist"
        aria-orientation="vertical"
        aria-label="Super app tabs"
        onKeyDown={handleKeyDown}
      >
        {modules.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={item.id === active}
            aria-controls={`panel-${item.id}`}
            tabIndex={item.id === active ? 0 : -1}
            className="sidebar__tab"
            title={expanded ? undefined : item.title}
            onClick={() => onSelect(item.id)}
          >
            {item.icon}
            <span className="sidebar__label">{item.title}</span>
          </button>
        ))}
      </nav>

      <img className="sidebar__logo" src={logoUrl} alt="Chronicle" width="40" height="40" draggable={false} />
    </aside>
  )
}
