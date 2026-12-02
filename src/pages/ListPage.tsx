import { Navigate, useParams } from 'react-router-dom'
import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { tasksInList } from '../model/views'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { QuickAdd } from '../tasks/QuickAdd'
import { TaskList } from '../tasks/TaskRow'

export function ListPage({ data }: { data: TodoSnapshot }) {
  const { id = 'eingang' } = useParams()
  const { openTask } = useSheet()
  const category = data.categories.find((c) => c.id === id)
  if (id !== 'eingang' && !category) return <Navigate to="/listen" replace />
  const tasks = tasksInList(data.tasks, id)
  const open = tasks.filter((t) => t.status !== 'done')
  const done = tasks.filter((t) => t.status === 'done')

  return (
    <div className="page">
      <header className="page-head">
        {category && <span className="cat-dot big" style={{ background: category.color }} />}
        <h1>{category?.name ?? 'Eingang'}</h1>
        <CleanUpButton tasks={tasks} all={data.tasks} />
      </header>
      <QuickAdd categories={data.categories} defaults={{ categoryId: category?.id }} placeholder={`Aufgabe in „${category?.name ?? 'Eingang'}“`} />
      <TaskList
        tasks={[...open, ...done]}
        all={data.tasks}
        categories={data.categories}
        showCategory={false}
        onOpen={(t) => openTask(t.id)}
        empty="Hier ist noch nichts. Schreib oben deine erste Aufgabe hinein."
      />
    </div>
  )
}
