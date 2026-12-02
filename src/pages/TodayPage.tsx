import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { formatDayLong, today } from '../lib/dates'
import { dueOn, overdue } from '../model/views'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { QuickAdd } from '../tasks/QuickAdd'
import { TaskList } from '../tasks/TaskRow'

export function TodayPage({ data }: { data: TodoSnapshot }) {
  const { openTask } = useSheet()
  const now = today()
  const late = overdue(data.tasks, now)
  const todays = dueOn(data.tasks, now)
  const open = todays.filter((t) => t.status !== 'done').length + late.length

  return (
    <div className="page">
      <header className="page-head">
        <h1>Heute</h1>
        <CleanUpButton tasks={todays} all={data.tasks} />
      </header>
      <p className="muted page-sub">
        {formatDayLong(now)} · {open === 0 ? 'Nichts mehr offen' : open === 1 ? '1 Aufgabe offen' : `${open} Aufgaben offen`}
      </p>
      <div className="desktop-add">
        <QuickAdd categories={data.categories} defaults={{ due: now }} placeholder="Aufgabe für heute hinzufügen" />
      </div>
      {late.length > 0 && (
        <section>
          <h2 className="section-title late-title">Überfällig</h2>
          <TaskList tasks={late} all={data.tasks} categories={data.categories} onOpen={(t) => openTask(t.id)} />
        </section>
      )}
      <section>
        {late.length > 0 && <h2 className="section-title">Heute</h2>}
        <TaskList
          tasks={todays}
          all={data.tasks}
          categories={data.categories}
          showDate={false}
          onOpen={(t) => openTask(t.id)}
          empty={late.length === 0 ? 'Für heute steht nichts an. Genieß den Tag!' : 'Für heute selbst steht nichts an.'}
        />
      </section>
    </div>
  )
}
