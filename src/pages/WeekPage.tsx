import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { formatDay, formatDayLong, today } from '../lib/dates'
import { dueOn, overdue, weekDays } from '../model/views'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { TaskList } from '../tasks/TaskRow'
import { Icon } from '../ui/Icon'

export function WeekPage({ data }: { data: TodoSnapshot }) {
  const { openTask, openAdd } = useSheet()
  const now = today()
  const days = weekDays(now)
  const late = overdue(data.tasks, now)
  const shown = [...late, ...days.flatMap((day) => dueOn(data.tasks, day))]

  return (
    <div className="page">
      <header className="page-head">
        <h1>Diese Woche</h1>
        <CleanUpButton tasks={shown} all={data.tasks} />
      </header>
      {late.length > 0 && (
        <section>
          <h2 className="section-title late-title">Überfällig</h2>
          <TaskList tasks={late} all={data.tasks} categories={data.categories} onOpen={(t) => openTask(t.id)} />
        </section>
      )}
      {days.map((day) => {
        const tasks = dueOn(data.tasks, day)
        const label = formatDay(day, now)
        return (
          <section key={day} className="day-section">
            <div className="day-head">
              <h2 className="section-title">
                {label === 'Heute' || label === 'Morgen' ? `${label} · ` : ''}
                {formatDayLong(day)}
              </h2>
              <button type="button" className="icon-button ghost" aria-label={`Aufgabe für ${formatDayLong(day)} hinzufügen`} onClick={() => openAdd({ due: day })}>
                <Icon name="plus" size={18} />
              </button>
            </div>
            <TaskList tasks={tasks} all={data.tasks} categories={data.categories} showDate={false} onOpen={(t) => openTask(t.id)} />
          </section>
        )
      })}
    </div>
  )
}
