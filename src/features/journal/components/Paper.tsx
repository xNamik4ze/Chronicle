import { countWords } from '../wordCount'

interface PaperProps {
  value: string
  onChange: (text: string) => void
}

/** Journal page: ruled paper with a margin and handwriting font (styled in index.css). */
export function Paper({ value, onChange }: PaperProps) {
  const words = countWords(value)
  return (
    <section className="paper">
      <label htmlFor="diary-text" className="paper__label">
        Journal
      </label>
      <textarea
        id="diary-text"
        className="paper__text"
        placeholder="How was your day?"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="paper__count" aria-hidden="true">
        {words} {words === 1 ? 'word' : 'words'}
      </span>
    </section>
  )
}
