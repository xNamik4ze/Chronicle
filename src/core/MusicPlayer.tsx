import { useEffect, useRef, useState } from 'react'

/**
 * Background music via the official YouTube embed (needs internet). Browsers block autoplay with sound,
 * so press play once per visit. To change the track, edit VIDEO_ID and TITLE below.
 */
const VIDEO_ID = 'oHPy7r2RDVE'
const TITLE = '72 Seasons — Makoto Shinkai'
const VOLUME_KEY = 'chronicle.musicVolume'

/** The subset of the YouTube player API used here. */
interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  setVolume(value: number): void
  destroy(): void
}
/** The YouTube IFrame API entry point. */
interface YTApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      width: string
      height: string
      playerVars: Record<string, string | number>
      events: { onReady: () => void; onStateChange: (event: { data: number }) => void; onError: () => void }
    },
  ) => YTPlayer
}
declare global {
  interface Window {
    YT?: YTApi
    onYouTubeIframeAPIReady?: () => void
  }
}

/** Cached promise so the YouTube script loads only once. */
let apiPromise: Promise<YTApi> | null = null
function loadYouTubeApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  apiPromise ??= new Promise<YTApi>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      apiPromise = null
      reject(new Error('YouTube API could not be loaded'))
    }
    document.head.appendChild(script)
  })
  return apiPromise
}

/** Reads the saved volume (1-100), defaulting to 40. */
function readVolume(): number {
  try {
    const value = Number(localStorage.getItem(VOLUME_KEY))
    return Number.isFinite(value) && value > 0 && value <= 100 ? value : 40
  } catch {
    return 40
  }
}

/** Player lifecycle state. */
type PlayState = 'loading' | 'paused' | 'playing' | 'error'

/** Floating background-music player with play/pause and volume. */
export function MusicPlayer() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<PlayState>('loading')
  const [volume, setVolume] = useState(readVolume)
  const playerRef = useRef<YTPlayer | null>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const volumeRef = useRef(volume)

  useEffect(() => {
    volumeRef.current = volume
  }, [volume])

  useEffect(() => {
    let cancelled = false
    const slot = document.createElement('div')
    hostRef.current?.appendChild(slot)
    loadYouTubeApi()
      .then((yt) => {
        if (cancelled) return
        playerRef.current = new yt.Player(slot, {
          videoId: VIDEO_ID,
          width: '100%',
          height: '100%',
          playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, loop: 1, playlist: VIDEO_ID },
          events: {
            onReady: () => {
              playerRef.current?.setVolume(volumeRef.current)
              setState('paused')
            },
            onStateChange: (event) => {
              if (event.data === 1) setState('playing')
              else if (event.data === 2) setState('paused')
              else if (event.data === 0) playerRef.current?.playVideo()
            },
            onError: () => setState('error'),
          },
        })
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
      playerRef.current?.destroy()
      playerRef.current = null
      slot.remove()
    }
  }, [])

  function toggle() {
    const player = playerRef.current
    if (!player || state === 'loading' || state === 'error') {
      setOpen(true)
      return
    }
    if (state === 'playing') player.pauseVideo()
    else player.playVideo()
  }

  function changeVolume(value: number) {
    setVolume(value)
    playerRef.current?.setVolume(value)
    try {
      localStorage.setItem(VOLUME_KEY, String(value))
    } catch {
      /* If the volume cannot be saved, ignore it. */
    }
  }

  const playing = state === 'playing'

  return (
    <div className="music" data-open={open} data-state={state}>
      <button
        type="button"
        className="music__fab"
        onClick={toggle}
        aria-label={playing ? 'Pause music' : 'Play music'}
        aria-pressed={playing}
        title={playing ? `Pause — ${TITLE}` : `Play — ${TITLE}`}
      >
        {playing ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
        )}
      </button>
      <button
        type="button"
        className="music__more"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={open ? 'Hide music panel' : 'Show music panel'}
        title="Music"
      >
        ♪
      </button>
      <div className="music__card" role="group" aria-label="Background music">
        <div className="music__frame" ref={hostRef} />
        <p className="music__title">{TITLE}</p>
        <label className="music__volume">
          <span>Volume</span>
          <input type="range" min={0} max={100} value={volume} onChange={(event) => changeVolume(Number(event.target.value))} />
        </label>
        {state === 'loading' && <p className="music__note">Loading player…</p>}
        {state === 'error' && (
          <p className="music__note">
            Could not load the player (it needs an internet connection, and the video must allow embedding).{' '}
            <a href={`https://www.youtube.com/watch?v=${VIDEO_ID}`} target="_blank" rel="noreferrer">
              Open on YouTube
            </a>
          </p>
        )}
      </div>
    </div>
  )
}
