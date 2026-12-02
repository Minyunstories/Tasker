import { useState } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { downloadBackup } from '../sync/backup'
import { CalendarSection } from './CalendarSection'
import { CategoriesSection } from './CategoriesSection'
import { SyncSection } from './SyncSection'
import './settings.css'

export function SettingsPage({ data }: { data: TodoSnapshot }) {
  const [backup, setBackup] = useState<'idle' | 'packing' | 'failed'>('idle')
  const download = async () => {
    setBackup('packing')
    try {
      await downloadBackup()
      setBackup('idle')
    } catch {
      setBackup('failed')
    }
  }

  return (
    <div className="page settings-page">
      <header className="page-head">
        <h1>Einstellungen</h1>
      </header>
      <CategoriesSection data={data} />
      <SyncSection />
      <CalendarSection data={data} />
      <section className="settings-section" aria-labelledby="backup-heading">
        <h2 id="backup-heading">Sicherung</h2>
        <p className="muted small">Alle Aufgaben als ZIP-Datei zum Aufbewahren, in derselben Form wie im Repository. Ohne Zugangsschlüssel.</p>
        <div className="button-row">
          <button onClick={() => void download()} disabled={backup === 'packing'}>
            {backup === 'packing' ? 'Wird gepackt …' : 'Sicherung herunterladen'}
          </button>
        </div>
        {backup === 'failed' && (
          <p className="status-error" role="alert">
            Die Sicherung konnte nicht erstellt werden.
          </p>
        )}
      </section>
    </div>
  )
}
