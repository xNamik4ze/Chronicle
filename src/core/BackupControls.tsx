import { useRef, useState, type ChangeEvent } from 'react'
import { ApiError } from './api'
import { createBackup, restoreBackup } from './backup'
import { BackupError, backupFileName, parseBackup } from './backupFormat'

/** A transient status or error message shown next to the buttons. */
interface Message {
  kind: 'ok' | 'error'
  text: string
}

/** Props for `BackupControls`. */
interface BackupControlsProps {
  /** Called after an import so the UI reloads its data. */
  onImported: () => void
}

const MESSAGE_VISIBLE_MS = 10_000

/** Export and import buttons for the JSON backup file. */
export function BackupControls({ onImported }: BackupControlsProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const [message, setMessageState] = useState<Message | null>(null)

  // The message clears itself after a few seconds so it does not linger in the top bar.
  function setMessage(next: Message) {
    window.clearTimeout(timerRef.current)
    setMessageState(next)
    timerRef.current = window.setTimeout(() => setMessageState(null), MESSAGE_VISIBLE_MS)
  }

  async function handleExport() {
    try {
      const backup = await createBackup()
      const fileName = backupFileName()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      URL.revokeObjectURL(url)
      setMessage({ kind: 'ok', text: `Exported ${backup.journal.length} ${backup.journal.length === 1 ? 'day' : 'days'} and ${backup.routines.length} ${backup.routines.length === 1 ? 'routine' : 'routines'} to ${fileName}.` })
    } catch (cause) {
      console.error(cause)
      const detail = cause instanceof ApiError ? ` ${cause.message}` : ' Please try again.'
      setMessage({ kind: 'error', text: `Could not export your data.${detail}` })
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // lets the same file be picked again
    if (!file) return

    try {
      const backup = parseBackup(await file.text())
      const ok = window.confirm(
        `Import ${backup.journal.length} ${backup.journal.length === 1 ? 'day' : 'days'} and ${backup.routines.length} ${backup.routines.length === 1 ? 'routine' : 'routines'} from "${file.name}"? Where a journal day already exists, the most recently edited version is kept; existing routines and times are never changed. Nothing is deleted.`,
      )
      if (!ok) return
      const result = await restoreBackup(backup)
      onImported()
      setMessage({
        kind: 'ok',
        text: `Imported: ${result.added} added, ${result.updated} updated, ${result.skipped} unchanged. Daily: ${result.routinesAdded} routines, ${result.logsAdded} times, ${result.goalsAdded} goals and ${result.questsAdded} side quests added. Shelf: ${result.shelfAdded} items added. Stars: ${result.starsAdded} added.`,
      })
    } catch (cause) {
      if (cause instanceof BackupError || cause instanceof ApiError) {
        setMessage({ kind: 'error', text: `Could not import. ${cause.message}` })
      } else {
        console.error(cause)
        setMessage({ kind: 'error', text: 'Could not import this file. Please try again.' })
      }
    }
  }

  return (
    <div className="backup">
      {message && (
        <p className="backup__msg" data-kind={message.kind} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
      <button type="button" className="btn" onClick={() => void handleExport()}>
        Export data
      </button>
      <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
        Import data
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => void handleFile(event)}
      />
    </div>
  )
}
