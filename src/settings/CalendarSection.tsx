import { useEffect, useRef, useState } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { createCalendar, forgetToken, preloadSignIn, prefersRedirect, redirectUri, signIn, signInByRedirect, storedToken, takeRedirectResult } from '../calendar/google'
import { useCalendarStatus } from '../calendar/useCalendarMirror'
import { putRecords } from '../storage/db'

const STATE_TEXT = {
  off: 'Aus',
  'needs-login': 'Bitte bei Google anmelden, dann werden die Termine übertragen.',
  pending: 'Änderungen werden gleich übertragen.',
  running: 'Wird übertragen …',
  idle: 'Kalender ist aktuell.',
  error: 'Fehler',
} as const

export function CalendarSection({ data }: { data: TodoSnapshot }) {
  const pref = data.calendar
  const status = useCalendarStatus()
  const [clientId, setClientId] = useState(pref?.clientId ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const savePref = (patch: Partial<NonNullable<typeof pref>>) => putRecords('prefs', [{ id: 'calendar', updatedAt: '', ...pref, ...patch }])

  const redirect = prefersRedirect()
  useEffect(() => {
    if (!redirect) preloadSignIn()
  }, [redirect])

  // Back from Google on a phone: finish what was started.
  const handled = useRef(false)
  useEffect(() => {
    if (handled.current || !data.loaded) return
    handled.current = true
    const result = takeRedirectResult()
    if (!result) return
    if (result.error) {
      setMessage(`Google hat die Anmeldung nicht bestätigt (${result.error}). Prüfe, ob ${redirectUri()} in Google als „Autorisierte Weiterleitungs-URI“ eingetragen ist.`)
      return
    }
    if (result.then === 'connect') void connect(result.clientId)
    else status.run()
    // Runs once, when the data is there.
  }, [data.loaded])

  const connect = async (fromRedirect?: string) => {
    const id = fromRedirect ?? (clientId.trim() || pref?.clientId)
    if (!id) return setMessage('Es fehlt die Client-ID aus deinem Google-Projekt.')
    if (!storedToken() && redirect) return signInByRedirect(id, 'connect')
    setBusy(true)
    setMessage(null)
    try {
      const token = storedToken() ?? (await signIn(id))
      const calendarId = pref?.calendarId ?? (await createCalendar(token))
      await savePref({ clientId: id, calendarId, enabled: true })
      status.run()
    } catch (error) {
      setMessage(`Das hat nicht geklappt: ${(error as Error).message}. Prüfe die Client-ID und ob ${window.location.origin} in Google als „Autorisierter JavaScript-Ursprung“ eingetragen ist.`)
    } finally {
      setBusy(false)
    }
  }

  const login = async () => {
    if (!pref?.clientId) return
    if (redirect) return signInByRedirect(pref.clientId, 'login')
    setBusy(true)
    try {
      await signIn(pref.clientId)
      status.run()
    } catch {
      // closed
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-section" aria-labelledby="cal-heading">
      <h2 id="cal-heading">Google Kalender</h2>
      <p className="muted small">
        Jede offene Aufgabe mit Datum erscheint im eigenen Kalender „Aufgaben“. Mit Uhrzeit erinnert dich das Handy genau dann. Abgehakte Aufgaben verschwinden wieder
        aus dem Kalender. Übertragen wird, solange die App offen ist; die Google-Anmeldung hält etwa eine Stunde.
      </p>
      {pref?.enabled ? (
        <>
          <p className={`sync-current calendar-${status.state}`}>
            <span className="sync-dot" aria-hidden="true" />
            {status.state === 'error' ? status.message : STATE_TEXT[status.state]}
            {status.last && status.state === 'idle' ? ` Zuletzt um ${new Date(status.last).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.` : ''}
          </p>
          <div className="button-row">
            {status.state === 'needs-login' && (
              <button className="primary" onClick={() => void login()} disabled={busy}>
                Bei Google anmelden
              </button>
            )}
            {status.state !== 'needs-login' && (
              <button onClick={status.run} disabled={busy || status.state === 'running'}>
                Jetzt abgleichen
              </button>
            )}
            <button
              className="ghost danger"
              onClick={() => {
                forgetToken()
                void savePref({ enabled: false })
              }}
            >
              Ausschalten
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="field">
            <span>Client-ID</span>
            <input type="text" value={clientId} placeholder="…apps.googleusercontent.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setClientId(e.target.value)} />
          </label>
          <div className="button-row">
            <button className="primary" onClick={() => void connect()} disabled={busy}>
              {pref?.calendarId ? 'Wieder einschalten' : 'Mit Google verbinden'}
            </button>
          </div>
        </>
      )}
      {message && (
        <p className="status-error" role="alert">
          {message}
        </p>
      )}
      <details className="help">
        <summary>So bekommst du eine Client-ID (einmalig, ca. 10 Minuten)</summary>
        <ol>
          <li>
            <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">
              Google Cloud Console
            </a>{' '}
            öffnen und ein Projekt anlegen, z. B. „Aufgaben“.
          </li>
          <li>
            Unter „APIs &amp; Dienste“ → „Bibliothek“ die <strong>Google Calendar API</strong> aktivieren.
          </li>
          <li>
            „OAuth-Zustimmungsbildschirm“ einrichten: Typ „Extern“, App-Name „Aufgaben“, deine E-Mail. Bei „Testnutzer“ deine eigene Google-Adresse eintragen.
          </li>
          <li>
            „Anmeldedaten“ → „Anmeldedaten erstellen“ → „OAuth-Client-ID“ → Typ „Webanwendung“. Bei „Autorisierte JavaScript-Quellen“ eintragen: <code>{window.location.origin}</code>
            . Bei „Autorisierte Weiterleitungs-URIs“ (für die Anmeldung auf dem Handy): <code>{redirectUri()}</code>
          </li>
          <li>Die Client-ID kopieren und oben einfügen. Sie gilt dann für alle deine Geräte.</li>
        </ol>
      </details>
    </section>
  )
}
