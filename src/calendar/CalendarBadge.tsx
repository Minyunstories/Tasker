import { useState } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { Icon } from '../ui/Icon'
import { prefersRedirect, signIn, signInByRedirect } from './google'
import { useCalendarStatus } from './useCalendarMirror'

/** Shown only when the calendar needs a tap: Google wants a fresh sign-in about every hour. */
export function CalendarBadge({ data }: { data: TodoSnapshot }) {
  const calendar = useCalendarStatus()
  const [busy, setBusy] = useState(false)
  if (calendar.state !== 'needs-login' && calendar.state !== 'error') return null
  const clientId = data.calendar?.clientId
  return (
    <button
      type="button"
      className={`calendar-badge calendar-${calendar.state}`}
      disabled={busy}
      title={calendar.state === 'error' ? calendar.message : 'Kalender: bei Google anmelden, damit Termine übertragen werden'}
      aria-label={calendar.state === 'error' ? `Kalender: ${calendar.message}` : 'Kalender abgleichen: bei Google anmelden'}
      onClick={async () => {
        if (calendar.state === 'error' || !clientId) return calendar.run()
        if (prefersRedirect()) return signInByRedirect(clientId, 'login')
        setBusy(true)
        try {
          await signIn(clientId)
          calendar.run()
        } catch {
          // Closed the window: the badge stays.
        } finally {
          setBusy(false)
        }
      }}
    >
      <Icon name="calendarPlus" size={20} />
      <span className="calendar-badge-dot" aria-hidden="true" />
    </button>
  )
}
