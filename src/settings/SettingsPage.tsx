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
      <section className="settings-section" aria-labelledby="tips-heading">
        <h2 id="tips-heading">Schneller ans Ziel</h2>
        <ul className="tips">
          <li>
            <strong>Am PC:</strong> <kbd>Q</kbd> oder <kbd>N</kbd> neue Aufgabe, <kbd>/</kbd> Suche, <kbd>H</kbd> Heute, <kbd>W</kbd> Woche.
          </li>
          <li>
            <strong>Am Handy:</strong> eine Aufgabe nach rechts wischen hakt sie ab, nach links schiebt sie auf morgen.
          </li>
          <li>
            <strong>Teilen (Android):</strong> wenn die App installiert ist, im Teilen-Menü einer anderen App „Aufgaben“ wählen. Der Text landet als neue Aufgabe. Auf dem
            iPhone erlaubt Apple das für Web-Apps leider nicht.
          </li>
          <li>
            <strong>Beim Eintragen:</strong> „30 Minuten vorher“ oder „einen Tag vorher“ stellt die Kalender-Erinnerung.
          </li>
        </ul>
      </section>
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
