import type { ReactNode } from 'react'
import { Icon } from './core/Icon'

/** Id of a super-app tab. */
export type ModuleId = 'journal' | 'daily' | 'shelf' | 'stars' | 'insights' | 'data'

/** Metadata for one tab. */
export interface ModuleInfo {
  id: ModuleId
  /** Tab name: shown in the sidebar and as the page heading. */
  title: string
  /** Small subtitle under the page heading. Edit here anytime. */
  tagline: string
  icon: ReactNode
}

/**
 * Tabs of the super app, in left-sidebar order.
 * To add a feature, add an entry here and a matching content pane in App.tsx.
 */
export const MODULES: readonly ModuleInfo[] = [
  {
    id: 'journal',
    title: 'Journal',
    tagline: 'Moments and Memories',
    icon: (
      <Icon>
        <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v16H6.5A1.5 1.5 0 0 0 5 20.5v-16Z" />
        <path d="M5 20.5A1.5 1.5 0 0 0 6.5 22H19v-3" />
        <path d="M9 8h6M9 12h4" />
      </Icon>
    ),
  },
  {
    id: 'daily',
    title: 'Daily',
    tagline: 'Routines and habits, measured in time.',
    icon: (
      <Icon>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </Icon>
    ),
  },
  {
    id: 'shelf',
    title: 'Shelf',
    tagline: 'Books, films and stories — on the shelf',
    icon: (
      <Icon>
        <path d="M3.5 20.5h17" />
        <path d="M5.5 20.5V8.5h4v12M9.5 20.5v-15h4v15M13.5 20.5l3.2-13.8 3.3.8-3 13" />
      </Icon>
    ),
  },
  {
    id: 'stars',
    title: 'Stars',
    tagline: 'Reasons to keep going, folded into paper.',
    icon: (
      <Icon>
        <path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6-4.5-4.1 6-.7L12 3.5Z" />
      </Icon>
    ),
  },
  {
    id: 'insights',
    title: 'Insights',
    tagline: 'What your days are telling you',
    icon: (
      <Icon>
        <path d="M4 20V4" />
        <path d="M4 20h16" />
        <path d="M7.5 14.5l3-4 3 2.5 4-6" />
        <circle cx="17.5" cy="7" r="1.2" />
      </Icon>
    ),
  },
  {
    id: 'data',
    title: 'Data',
    tagline: 'Where your entries live, and how to back them up.',
    icon: (
      <Icon>
        <ellipse cx="12" cy="5.5" rx="7" ry="2.5" />
        <path d="M5 5.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" />
        <path d="M5 11.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" />
      </Icon>
    ),
  },
]
