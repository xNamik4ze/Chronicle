import { useEffect, useRef, type ReactNode } from 'react'

interface DrawerProps {
  open: boolean
  onClose: () => void
  children: ReactNode
}

/** Dark-glass panel sliding in from the right edge. Closes with ×, Esc or a click outside. */
export function Drawer({ open, onClose, children }: DrawerProps) {
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const before = document.activeElement
    panel.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (before instanceof HTMLElement) before.focus()
    }
  }, [open, onClose])

  return (
    <>
      <div className="shelf__scrim" data-open={open} onClick={onClose} aria-hidden="true" />
      <aside className="shelf__drawer" data-open={open} ref={panel} tabIndex={-1} inert={!open} aria-label="Item details">
        <button type="button" className="shelf__drawer-close" onClick={onClose} aria-label="Close details">
          ×
        </button>
        <div className="shelf__drawer-body">{children}</div>
      </aside>
    </>
  )
}
