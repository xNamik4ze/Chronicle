import { getServerInfo } from '../../core/api'
import { AutoBackup } from '../../core/AutoBackup'
import { BackupControls } from '../../core/BackupControls'
import { MotionSetting } from '../../core/MotionSetting'
import { PageHeader } from '../../core/PageHeader'
import { useQuery } from '../../core/query'

interface DataPageProps {
  title: string
  tagline: string
  /** Called after an import finishes so the open tabs reload their data. */
  onImported: () => void
}

export function DataPage({ title, tagline, onImported }: DataPageProps) {
  const info = useQuery(getServerInfo, [])

  return (
    <main className="page page--single">
      <PageHeader title={title} tagline={tagline} />
      <section className="data">
        {info.status === 'ready' && (
          <p className="data__note">
            Everything is stored in <code>{info.value.dbPath}</code> on this computer ({info.value.entryCount}{' '}
            {info.value.entryCount === 1 ? 'day' : 'days'} written, {info.value.routineCount}{' '}
            {info.value.routineCount === 1 ? 'routine' : 'routines'}). Back it up by copying that file, or export a JSON
            backup below.
          </p>
        )}
        {info.status === 'error' && <p className="data__note">Could not read info from the server.</p>}
        <BackupControls onImported={onImported} />
        <AutoBackup />
        <MotionSetting />
      </section>
    </main>
  )
}
