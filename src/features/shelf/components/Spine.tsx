import { animeColors, lightNovelColors, mangaColor, movieTint, SHAPE_LABEL, shapeOf, spineColor, spineSize, spineTitle, STATUS_LABELS, tvTint } from '../look'
import type { ShelfItem } from '../types'

interface SpineProps {
  item: ShelfItem
  selected: boolean
  onSelect: (id: string) => void
  /** Part of the glowing constellation (matches the search, or is tied to the open item). */
  lit?: boolean
  /** Fades out when a search is active and this item does not match. */
  dim?: boolean
}

/** Spine of one item: each shape has its own look; only the title is shown (no author). Manga volume circle shows the volume being read. */
function SpineButton({ item, selected, onSelect }: SpineProps) {
  const { height, width } = spineSize(item)
  const shape = shapeOf(item)
  const long = spineTitle(item).length > 14 ? ' spine--long' : ''
  const label = `${item.title}, ${SHAPE_LABEL[shape].toLowerCase()}, ${STATUS_LABELS[item.kind][item.status].toLowerCase()}`
  const common = {
    type: 'button' as const,
    'aria-label': label,
    'aria-pressed': selected,
    title: item.title,
    'data-selected': selected,
    'data-item-id': item.id,
    onClick: () => onSelect(item.id),
  }
  const crest = <i className="spine__crest" />
  const style = (vars: Record<string, string>) => ({ height, width, ...vars })

  if (shape === 'movie') {
    return (
      <button {...common} className={`spine spine--movie${long}`} style={style({ '--c': movieTint(item) })}>
        <i className="spine__ap" />
        <span className="spine__title">{item.title}</span>
        <i className="spine__gold" />
      </button>
    )
  }

  if (shape === 'series') {
    return (
      <button {...common} className={`spine spine--series${long}`} style={style({ '--g': tvTint(item) })}>
        {crest}
        <span className="spine__title">{item.title}</span>
        <i className="spine__notch" />
      </button>
    )
  }

  if (shape === 'anime') {
    const [deep, bright] = animeColors(item)
    return (
      <button {...common} className={`spine spine--anime${long}`} style={style({ '--a': deep, '--a2': bright })}>
        <i className="spine__sakura">✿</i>
        <span className="spine__title" lang={item.originalTitle ? 'ja' : undefined}>
          {spineTitle(item)}
        </span>
        <i className="spine__gold" />
      </button>
    )
  }

  if (shape === 'lightnovel') {
    const [cloth, shade] = lightNovelColors(item)
    return (
      <button {...common} className={`spine spine--lightnovel${long}`} style={style({ '--b': cloth, '--b2': shade })}>
        {crest}
        <span className="spine__title" lang={item.originalTitle ? 'ja' : undefined}>
          {spineTitle(item)}
        </span>
        <i className="spine__ribbon" />
      </button>
    )
  }

  if (shape === 'manga') {
    return (
      <button {...common} className={`spine spine--manga${long}`} style={style({ '--s': mangaColor(item) })}>
        <i className="spine__vol">{item.status === 'done' ? '✓' : item.status === 'active' && item.current ? item.current : ''}</i>
        <span className="spine__title" lang={item.originalTitle ? 'ja' : undefined}>
          {spineTitle(item)}
        </span>
        <i className="spine__seal">巻</i>
      </button>
    )
  }

  const color = spineColor(item)
  return (
    <button
      {...common}
      className={`spine spine--book${shape === 'paperback' ? ' spine--paperback' : ''}${long}`}
      style={{ height, width, background: `linear-gradient(90deg, ${color}, ${color}d0 60%, #0005)` }}
    >
      <span className="spine__title">{item.title}</span>
    </button>
  )
}

/** Warm glow behind the selected item. Lives in `.spine-wrap`, so it is not boxed like the spine's own shadow. */
export function Spine(props: SpineProps) {
  return (
    <span className="spine-wrap" data-selected={props.selected} data-lit={props.lit ?? false} data-dim={props.dim ?? false}>
      <SpineButton {...props} />
    </span>
  )
}
