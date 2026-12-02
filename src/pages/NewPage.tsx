import { useEffect, useState } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { today } from '../lib/dates'
import { dueOn, overdue } from '../model/views'
import { QuickAdd } from '../tasks/QuickAdd'
import { Link } from 'react-router-dom'
import { takeShared } from '../app/share'

/** The phone's start page: straight into writing a new task. */
export function NewPage({ data }: { data: TodoSnapshot }) {
  const [saved, setSaved] = useState<string | null>(null)
  const [shared] = useState(() => takeShared() ?? undefined)
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(null), 3500)
    return () => clearTimeout(timer)
  }, [saved])
  const now = today()
  const open = [...overdue(data.tasks, now), ...dueOn(data.tasks, now)].filter((t) => t.status !== 'done').length

  return (
    <div className="page new-page">
      <header className="page-head">
        <h1>Neue Aufgabe</h1>
      </header>
      {saved && (
        <p className="entry-saved" role="status">
          ✓ Gespeichert: {saved}
        </p>
      )}
      <QuickAdd categories={data.categories} defaults={shared ? { text: shared } : undefined} big autoFocus onSaved={setSaved} />
      <Link to="/heute" className="today-link">
        Heute: {open === 0 ? 'nichts offen' : open === 1 ? '1 Aufgabe offen' : `${open} Aufgaben offen`} →
      </Link>
    </div>
  )
}
