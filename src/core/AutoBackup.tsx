import { useState } from 'react'
import { createAutoBackup, errorMessage, getAutoBackups } from './api'
import { useQuery } from './query'
import { whenLabel } from './whenLabel'

/** Automatic daily copies of the database, with a "Back up now" button. */
export function AutoBackup() {
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const backups = useQuery(getAutoBackups, [reload])

  async function backUpNow() {
    setBusy(true)
    setError(null)
    try {
      await createAutoBackup()
      setReload((value) => value + 1)
    } catch (cause) {
      setError(errorMessage(cause, 'Could not make a copy. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const files = backups.status === 'ready' ? backups.value.files : []

  return (
    <div className="autobackup">
      <h2 className="autobackup__title">Automatic backup</h2>
      <p className="data__note autobackup__note">
        A copy of your database is saved once a day while the app runs. The newest 14 are kept.
        {backups.status === 'ready' && (
          <>
            {' '}
            Folder: <code>{backups.value.dir}</code>
          </>
        )}
      </p>
      <p className="autobackup__last" role="status">
        {backups.status === 'loading' && 'Checking…'}
        {backups.status === 'error' && 'Could not read the backup list.'}
        {backups.status === 'ready' && (files.length > 0 ? `Last copy: ${whenLabel(files[0].createdAt)} · ${files.length} kept` : 'No copy yet.')}
      </p>
      {error && (
        <p className="backup__msg" data-kind="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn" disabled={busy} onClick={() => void backUpNow()}>
        {busy ? 'Backing up…' : 'Back up now'}
      </button>
      <p className="autobackup__hint">To restore: close the app, then copy one of those files over the database file and start the app again.</p>
    </div>
  )
}
