import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, formatDay, formatRepeat, today } from '../lib/dates'
import type { Category, Task } from '../model/types'
import { subtasksOf } from '../model/views'
import { setStatus, updateTask } from '../storage/records'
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
  const swipe = useSwipe({
    right: () => void setStatus(task, task.status === 'done' ? 'open' : 'done', all),
    left: () => {
      if (task.status === 'done') return
      const tomorrow = addDays(now, 1)
      void updateTask(task, { due: task.due && task.due >= tomorrow ? addDays(task.due, 1) : tomorrow })
    },
  })

  return (
    <li className={`task-row-wrap${swipe.dx > 0 ? ' swipe-right' : swipe.dx < 0 ? ' swipe-left' : ''}`} {...swipe.handlers}>
      <span className="swipe-hint swipe-hint-done" aria-hidden="true">
        <Icon name="check" size={18} /> {task.status === 'done' ? 'Wieder offen' : 'Erledigt'}
      </span>
      <span className="swipe-hint swipe-hint-later" aria-hidden="true">
        Morgen <Icon name="next" size={18} />
      </span>
      <div className={`task-row${task.status === 'done' ? ' done' : ''}${swipe.active ? ' swiping' : ''}`} style={swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined}>
      <CheckButton task={task} all={all} />
      <button type="button" className="task-main" onClick={() => !swipe.justSwiped() && (task.board ? navigate(`/board/${task.id}`) : onOpen(task))}>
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
        {subs.length > 0 && (
          <span className="progress" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={subs.length} aria-valuenow={doneSubs}>
            <span style={{ width: `${(doneSubs / subs.length) * 100}%` }} />
          </span>
        )}
      </button>
      {showCategory && category && (
        <span className="task-cat" title={category.name}>
          <span className="cat-dot" style={{ background: category.color }} />
          <span className="task-cat-name">{category.name}</span>
        </span>
      )}
      </div>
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

const SWIPE_DONE = 80

/** Touch only: swipe a row right to check it, left to move it to tomorrow. Up and down still scroll. */
function useSwipe(actions: { right: () => void; left: () => void }) {
  const [dx, setDx] = useState(0)
  const [active, setActive] = useState(false)
  const start = useRef<{ x: number; y: number; id: number; decided: boolean } | null>(null)
  const swiped = useRef(0)

  const end = (commit: boolean) => {
    if (commit && start.current?.decided) {
      swiped.current = Date.now()
      if (dxRef.current >= SWIPE_DONE) actions.right()
      else if (dxRef.current <= -SWIPE_DONE) actions.left()
    }
    start.current = null
    setActive(false)
    setDx(0)
  }
  const dxRef = useRef(0)
  dxRef.current = dx

  return {
    dx,
    active,
    justSwiped: () => Date.now() - swiped.current < 400,
    handlers: {
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        if (event.pointerType !== 'touch') return
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, decided: false }
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        const s = start.current
        if (!s || event.pointerId !== s.id) return
        const x = event.clientX - s.x
        const y = event.clientY - s.y
        if (!s.decided) {
          if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) return end(false)
          if (Math.abs(x) < 12 || Math.abs(x) < Math.abs(y) * 1.5) return
          s.decided = true
          setActive(true)
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        setDx(Math.max(-140, Math.min(140, x)))
      },
      onPointerUp: () => end(true),
      onPointerCancel: () => end(false),
    },
  }
}
