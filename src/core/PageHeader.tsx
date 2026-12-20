import type { ReactNode } from 'react'

/** Props for `PageHeader`. */
interface PageHeaderProps {
  /** Tab name, shown as the large title. */
  title: string
  /** Small line under the title. */
  tagline: string
  /** Right side of the header bar (e.g. today's date). */
  children?: ReactNode
}

/** Page title bar with a tagline and an optional right-hand slot. */
export function PageHeader({ title, tagline, children }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div>
        <h1 className="page-head__title">{title}</h1>
        <p className="page-head__tagline">{tagline}</p>
      </div>
      {children}
    </header>
  )
}
