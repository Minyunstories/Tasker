import { useNavigate } from 'react-router-dom'
import { formatDay, formatRepeat, today } from '../lib/dates'
import type { Category, Task } from '../model/types'
import { subtasksOf } from '../model/views'
import { setStatus } from '../storage/records'
import { Icon } from '../ui/Icon'

interface Props {
  task: Task
  all: Task[]
  categories: Category[]
  /** Show the date (off where the heading already says the day). */
  showDate?: boolean
  showCategory?: boolean
  onOpen: (task: Task) => void
}

export function CheckButton({ task, all, label }: { task: Task; all: Task[]; label?: string }) {
  const done = task.status === 'done'
  return (
    <button
      type="button"
      className={`check prio-${task.priority ?? 4}${done ? ' checked' : ''}`}
      role="checkbox"
      aria-checked={done}
      aria-label={label ?? `${task.title} ${done ? 'nicht mehr abhaken' : 'abhaken'}`}
      onClick={(event) => {
        event.stopPropagation()
        void setStatus(task, done ? 'open' : 'done', all)
      }}
    >
      <Icon name="check" size={14} />
    </button>
  )
}

export function TaskRow({ task, all, categories, showDate = true, showCategory = true, onOpen }: Props) {
  const now = today()
  const subs = subtasksOf(task, all)
  const doneSubs = subs.filter((s) => s.status === 'done').length
  const category = categories.find((c) => c.id === task.categoryId)
  const parent = task.parentId ? all.find((t) => t.id === task.parentId) : undefined
  const late = task.due && task.due < now && task.status !== 'done'
  const navigate = useNavigate()

  return (
    <li className={`task-row${task.status === 'done' ? ' done' : ''}`}>
      <CheckButton task={task} all={all} />
      <button type="button" className="task-main" onClick={() => (task.board ? navigate(`/board/${task.id}`) : onOpen(task))}>
        <span className="task-title">
          {task.title}
          {task.status === 'doing' && <span className="doing-tag">In Arbeit</span>}
        </span>
        <span className="task-meta">
          {parent && <span className="meta-item">↳ {parent.title}</span>}
          {showDate && task.due && (
            <span className={`meta-item${late ? ' late' : task.due === now ? ' soon' : ''}`}>
              <Icon name="today" size={13} />
              {formatDay(task.due, now)}
            </span>
          )}
          {task.time && (
            <span className={`meta-item${late ? ' late' : ''}`}>
              <Icon name="clock" size={13} />
              {task.time}
            </span>
          )}
          {task.repeat && (
            <span className="meta-item" title={formatRepeat(task.repeat)}>
              <Icon name="repeat" size={13} />
              <span className="meta-wide">{formatRepeat(task.repeat)}</span>
            </span>
          )}
          {subs.length > 0 && (
            <span className="meta-item">
              <Icon name={task.board ? 'board' : 'subtasks'} size={13} />
              {doneSubs}/{subs.length}
            </span>
          )}
          {task.notes && (
            <span className="meta-item" aria-label="Mit Notiz">
              <Icon name="note" size={13} />
            </span>
          )}
        </span>
      </button>
      {showCategory && category && (
        <span className="task-cat" title={category.name}>
          <span className="cat-dot" style={{ background: category.color }} />
          <span className="task-cat-name">{category.name}</span>
        </span>
      )}
    </li>
  )
}

export function TaskList(props: Omit<Props, 'task'> & { tasks: Task[]; empty?: string }) {
  const { tasks, empty, ...rest } = props
  if (tasks.length === 0) return empty ? <p className="muted empty small">{empty}</p> : null
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} {...rest} />
      ))}
    </ul>
  )
}
