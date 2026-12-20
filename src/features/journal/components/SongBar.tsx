import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { formatSong, suggestSongs } from '../song'
import type { LibrarySong, Song } from '../types'

interface SongBarProps {
  songs: Song[]
  /** In-progress line as "Title - Artist"; held by the parent so it is saved with the entry. */
  pending: string
  onPendingChange: (text: string) => void
  onAdd: () => void
  onRemove: (index: number) => void
  /** Previously chosen songs, used as suggestions. */
  library: LibrarySong[]
  /** Pick a song from the suggestions. */
  onPick: (song: Song) => void
  /** Forget a song from suggestions (old entries are untouched). */
  onForget: (song: LibrarySong) => void
}

function NoteIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </svg>
  )
}

/** Compact song bar: one input for title and artist, plus the added songs. */
export function SongBar({ songs, pending, onPendingChange, onAdd, onRemove, library, onPick, onForget }: SongBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const suggestions = open ? suggestSongs(library, pending, songs) : []
  const showing = suggestions.length > 0
  const activeIndex = active < suggestions.length ? active : -1

  function pick(song: LibrarySong) {
    onPick({ title: song.title, artist: song.artist })
    setActive(-1)
    inputRef.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter that confirms IME text (Telex, pinyin) must not add a song.
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!showing) {
        setOpen(true)
        return
      }
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => ((Math.min(index, suggestions.length - 1) + 1 + step + suggestions.length + 1) % (suggestions.length + 1)) - 1)
    } else if (event.key === 'Escape' && showing) {
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = suggestions[activeIndex]
      if (chosen) pick(chosen)
      else onAdd()
    }
  }

  return (
    <section className="songs" aria-label="Melody of the Day">
      <span className="songs__icon">
        <NoteIcon />
      </span>
      {songs.length > 0 && (
        <ul className="songs__list">
          {songs.map((song, index) => (
            <li key={`${index}-${song.title}`} className="chip">
              <span className="chip__text">{formatSong(song)}</span>
              <button
                type="button"
                className="chip__remove"
                aria-label={`Remove ${song.title}`}
                onClick={() => {
                  onRemove(index)
                  inputRef.current?.focus()
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={inputRef}
        className="songs__input"
        type="text"
        placeholder={songs.length > 0 ? 'Title - Artist' : 'Melody of the Day: Title - Artist'}
        aria-label="Melody of the Day, as Title - Artist"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        value={pending}
        onChange={(event) => {
          onPendingChange(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {showing && (
        // Keep the input focused on mousedown so onBlur does not close the list before the click lands.
        <ul id={listId} className="songs__suggest" role="listbox" aria-label="Songs you have picked before" onMouseDown={(event) => event.preventDefault()}>
          {suggestions.map((song, index) => (
            <li key={song.id} id={`${listId}-${index}`} role="option" aria-selected={index === activeIndex} className={`songs__option${index === activeIndex ? ' songs__option--active' : ''}`}>
              <button type="button" className="songs__pick" onClick={() => pick(song)}>
                {formatSong(song)}
              </button>
              <button type="button" className="songs__forget" aria-label={`Forget ${song.title}`} title="Remove from suggestions" onClick={() => onForget(song)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="songs__add" onClick={onAdd} aria-label="Add song" title="Add song (Enter)">
        +
      </button>
    </section>
  )
}
