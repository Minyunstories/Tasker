import { useState } from 'react'
import type { Task } from '../model/types'
import { cleanUp } from '../storage/records'
import { Icon } from '../ui/Icon'

/** „Aufräumen“: takes the grey, checked tasks of this view away. */
export function CleanUpButton({ tasks, all }: { tasks: Task[]; all: Task[] }) {
  const [busy, setBusy] = useState(false)
  const count = tasks.filter((t) => t.status === 'done').length
  if (count === 0) return null
  return (
    <button
      type="button"
      className="cleanup"
      disabled={busy}
      aria-label={`Aufräumen: ${count} abgehakte ${count === 1 ? 'Aufgabe' : 'Aufgaben'} entfernen`}
      title="Abgehakte Aufgaben entfernen"
      onClick={async () => {
        setBusy(true)
        await cleanUp(tasks, all)
        setBusy(false)
      }}
    >
      <Icon name="broom" size={18} />
      <span className="cleanup-word">Aufräumen</span>
      <span className="cleanup-count">{count}</span>
    </button>
  )
}
