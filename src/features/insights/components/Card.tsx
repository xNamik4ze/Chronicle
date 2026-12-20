import type { ReactNode } from 'react'

interface CardProps {
  title: string
  /** Small text at the right of the title bar. */
  hint?: string
  className?: string
  children: ReactNode
}

/** Dark-glass card with a soft gold border. */
export function Card({ title, hint, className = '', children }: CardProps) {
  return (
    <section className={`icard ${className}`}>
      <h2 className="icard__title">
        <span>{title}</span>
        {hint && <small>{hint}</small>}
      </h2>
      {children}
    </section>
  )
}

/** Muted placeholder when a card has nothing to show yet. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="icard__empty">{children}</p>
}
