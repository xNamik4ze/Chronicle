import { MOODS } from '../mood'

// Custom emote images: drop files into src/assets/emotes/ named by `id` in mood.ts (grin.png, sad.webp...).
const IMAGES = import.meta.glob<string>('../../../assets/emotes/*.{png,webp,gif,svg,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
})

const IMAGE_BY_ID = new Map(
  Object.entries(IMAGES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, ''), url]),
)

interface EmoteProps {
  /** Emoji string stored in the data. */
  emoji: string
}

/** Show the custom emote image if present, else the system emoji. Decorative, hidden from screen readers. */
export function Emote({ emoji }: EmoteProps) {
  const id = MOODS.find((mood) => mood.emoji === emoji)?.id
  const src = id ? IMAGE_BY_ID.get(id) : undefined
  if (src) return <img className="emote emote--img" src={src} alt="" draggable={false} />
  return (
    <span className="emote emote--text" aria-hidden="true">
      {emoji}
    </span>
  )
}
