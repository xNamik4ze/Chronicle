import { useEffect, useState } from 'react'
import { MusicPlayer } from './core/MusicPlayer'
import { Sidebar } from './core/Sidebar'
import { DailyPage } from './features/daily/pages/DailyPage'
import { DataPage } from './features/data/DataPage'
import { InsightsPage } from './features/insights/pages/InsightsPage'
import { JournalPage } from './features/journal/pages/JournalPage'
import { StarsPage } from './features/stars/pages/StarsPage'
import { ShelfPage } from './features/shelf/pages/ShelfPage'
import { MODULES, type ModuleId } from './modules'

const ACTIVE_KEY = 'superapp.activeTab'

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // If saving fails (private mode, etc.), ignore it; the app still works.
  }
}

function initialTab(): ModuleId {
  const stored = readStored(ACTIVE_KEY)
  return MODULES.find((item) => item.id === stored)?.id ?? MODULES[0].id
}

/** Root component: tab sidebar plus all module panes. */
export default function App() {
  const [active, setActive] = useState<ModuleId>(initialTab)
  const [expanded, setExpanded] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  function selectTab(id: ModuleId) {
    setActive(id)
    writeStored(ACTIVE_KEY, id)
    setExpanded(false)
  }

  // Esc collapses the tab bar when it is expanded.
  useEffect(() => {
    if (!expanded) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [expanded])

  const journal = MODULES.find((item) => item.id === 'journal')!
  const daily = MODULES.find((item) => item.id === 'daily')!
  const shelf = MODULES.find((item) => item.id === 'shelf')!
  const stars = MODULES.find((item) => item.id === 'stars')!
  const insights = MODULES.find((item) => item.id === 'insights')!
  const data = MODULES.find((item) => item.id === 'data')!

  // All tabs stay mounted and are only hidden when inactive, so an unsaved journal draft
  // survives switching to another tab and back.
  return (
    <div className="shell">
      <MusicPlayer />
      <div className="sidebar-backdrop" data-open={expanded} onClick={() => setExpanded(false)} aria-hidden="true" />
      <Sidebar
        modules={MODULES}
        active={active}
        expanded={expanded}
        onSelect={selectTab}
        onToggle={() => setExpanded((current) => !current)}
      />
      <div className="content">
        <div role="tabpanel" id="panel-journal" aria-labelledby="tab-journal" hidden={active !== 'journal'}>
          <JournalPage title={journal.title} tagline={journal.tagline} reloadToken={reloadToken} />
        </div>
        <div role="tabpanel" id="panel-daily" aria-labelledby="tab-daily" hidden={active !== 'daily'}>
          <DailyPage title={daily.title} tagline={daily.tagline} reloadToken={reloadToken} />
        </div>
        <div role="tabpanel" id="panel-shelf" aria-labelledby="tab-shelf" hidden={active !== 'shelf'}>
          <ShelfPage title={shelf.title} tagline={shelf.tagline} reloadToken={reloadToken} />
        </div>
        <div role="tabpanel" id="panel-stars" aria-labelledby="tab-stars" hidden={active !== 'stars'}>
          <StarsPage title={stars.title} tagline={stars.tagline} reloadToken={reloadToken} />
        </div>
        <div role="tabpanel" id="panel-insights" aria-labelledby="tab-insights" hidden={active !== 'insights'}>
          <InsightsPage title={insights.title} tagline={insights.tagline} reloadToken={reloadToken} />
        </div>
        <div role="tabpanel" id="panel-data" aria-labelledby="tab-data" hidden={active !== 'data'}>
          <DataPage title={data.title} tagline={data.tagline} onImported={() => setReloadToken((token) => token + 1)} />
        </div>
      </div>
    </div>
  )
}
