import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { formatDay, today } from '../lib/dates'
import type { Task } from '../model/types'
import { parseTask } from '../lib/nl'
import { subtasksOf } from '../model/views'
import { boardColumns, columnOf as cardColumn, createTask, moveCard } from '../storage/records'
import { ColumnsDialog } from './ColumnsDialog'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { Icon } from '../ui/Icon'
import './board.css'


interface Drag {
  id: string
  pointerId: number
  x: number
  y: number
  dx: number
  dy: number
  width: number
  target: { status: string; beforeId: string | null } | null
}

/** Touch: hold this long before a card lifts; moving earlier scrolls instead. */
const HOLD_MS = 220
const MOVE_TOLERANCE = 8

export function BoardPage({ data }: { data: TodoSnapshot }) {
  const { id = '' } = useParams()
  const { openTask } = useSheet()
  const task = data.tasks.find((t) => t.id === id)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const scroller = useRef<HTMLDivElement>(null)
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null)
  const justDragged = useRef(false)

  const cards = task ? subtasksOf(task, data.tasks) : []
  const columnOf = (status: string) => (task ? cards.filter((c) => cardColumn(c, task) === status) : [])
  const [editColumns, setEditColumns] = useState(false)

  const findTarget = useCallback((x: number, y: number, draggedId: string): Drag['target'] => {
    // The column under the finger by its width alone, so a drop below the last card still counts.
    const columns = [...document.querySelectorAll<HTMLElement>('[data-column]')]
    const column = columns.find((el) => {
      const rect = el.getBoundingClientRect()
      return x >= rect.left && x <= rect.right
    })
    if (!column) return null
    const status = column.dataset.column!
    const items = [...column.querySelectorAll<HTMLElement>('[data-card]')].filter((el) => el.dataset.card !== draggedId)
    const before = items.find((el) => {
      const rect = el.getBoundingClientRect()
      return y < rect.top + rect.height / 2
    })
    return { status, beforeId: before?.dataset.card ?? null }
  }, [])

  const begin = (card: Task, element: HTMLElement, pointerId: number, x: number, y: number) => {
    const rect = element.getBoundingClientRect()
    const next: Drag = { id: card.id, pointerId, x, y, dx: x - rect.left, dy: y - rect.top, width: rect.width, target: null }
    next.target = findTarget(x, y, card.id)
    setDrag(next)
    navigator.vibrate?.(15)
  }

  const onPointerDown = (card: Task) => (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest('button:not(.card-body)')) return
    const element = event.currentTarget
    const { pointerId, clientX, clientY } = event
    if (event.pointerType === 'mouse') {
      // A mouse lifts the card once it moves a little, so a plain click still opens it.
      pending.current = { timer: setTimeout(() => {}, 0), x: clientX, y: clientY }
      const onMove = (move: PointerEvent) => {
        if (!pending.current) return
        if (Math.hypot(move.clientX - pending.current.x, move.clientY - pending.current.y) > MOVE_TOLERANCE) {
          pending.current = null
          window.removeEventListener('pointermove', onMove)
          begin(card, element, pointerId, move.clientX, move.clientY)
        }
      }
      const onUp = () => {
        pending.current = null
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      return
    }
    // Touch and pen: hold to lift.
    const timer = setTimeout(() => {
      pending.current = null
      begin(card, element, pointerId, clientX, clientY)
    }, HOLD_MS)
    pending.current = { timer, x: clientX, y: clientY }
    const cancel = (move: PointerEvent) => {
      if (!pending.current) return cleanup()
      if (move.type !== 'pointermove' || Math.hypot(move.clientX - pending.current.x, move.clientY - pending.current.y) > MOVE_TOLERANCE) {
        clearTimeout(pending.current.timer)
        pending.current = null
        cleanup()
      }
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', cancel)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('pointercancel', cancel)
    }
    window.addEventListener('pointermove', cancel)
    window.addEventListener('pointerup', cancel)
    window.addEventListener('pointercancel', cancel)
  }

  // While a card is lifted: follow the finger, keep the page from scrolling, scroll at the edges.
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return
    let frame = 0
    const onMove = (event: PointerEvent) => {
      const current = dragRef.current
      if (!current || event.pointerId !== current.pointerId) return
      setDrag({ ...current, x: event.clientX, y: event.clientY, target: findTarget(event.clientX, event.clientY, current.id) })
    }
    const finish = (event: PointerEvent) => {
      const current = dragRef.current
      if (!current || event.pointerId !== current.pointerId) return
      setDrag(null)
      justDragged.current = true
      setTimeout(() => (justDragged.current = false), 50)
      if (event.type === 'pointercancel' || !current.target || !task) return
      const card = cards.find((c) => c.id === current.id)
      if (!card) return
      void moveCard(card, current.target.status, current.target.beforeId, columnOf(current.target.status), data.tasks)
    }
    const stopScroll = (event: TouchEvent) => event.preventDefault()
    const edgeScroll = () => {
      const current = dragRef.current
      if (current) {
        const edge = 48
        const box = scroller.current
        if (box) {
          if (current.x < edge) box.scrollLeft -= 12
          else if (current.x > window.innerWidth - edge) box.scrollLeft += 12
        }
        if (current.y < edge + 40) window.scrollBy(0, -10)
        else if (current.y > window.innerHeight - edge - 70) window.scrollBy(0, 10)
      }
      frame = requestAnimationFrame(edgeScroll)
    }
    frame = requestAnimationFrame(edgeScroll)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    document.addEventListener('touchmove', stopScroll, { passive: false })
    document.body.classList.add('dragging')
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      document.removeEventListener('touchmove', stopScroll)
      document.body.classList.remove('dragging')
    }
    // cards and data change while dragging only through other devices; the latest render is used.
  }, [dragging, findTarget])

  if (data.loaded && !task) return <Navigate to="/listen" replace />
  if (!task) return null
  const category = data.categories.find((c) => c.id === task.categoryId)
  const dragged = drag ? cards.find((c) => c.id === drag.id) : undefined

  return (
    <div className="page board-page">
      <header className="page-head">
        <Link to={category ? `/liste/${category.id}` : '/liste/eingang'} className="back-link" aria-label="Zurück zur Liste">
          <Icon name="back" size={22} />
        </Link>
        <h1>{task.title}</h1>
        <CleanUpButton tasks={columnOf('done')} all={data.tasks} />
        <button type="button" className="icon-button ghost" aria-label="Spalten bearbeiten" title="Spalten bearbeiten" onClick={() => setEditColumns(true)}>
          <Icon name="columns" size={20} />
        </button>
        <button type="button" className="icon-button ghost" aria-label="Aufgabe bearbeiten" onClick={() => openTask(task.id)}>
          <Icon name="more" size={20} />
        </button>
      </header>
      <p className="muted small board-hint">Karten ziehen, um sie zu verschieben. Auf dem Handy erst kurz gedrückt halten.</p>
      <div className={`board${boardColumns(task).length > 3 ? " many" : ""}`} ref={scroller}>
        {boardColumns(task).map(({ id: status, name }) => {
          const column = columnOf(status)
          const target = drag?.target?.status === status ? drag.target : null
          return (
            <section key={status} className={`column column-${status}${target ? ' drop-here' : ''}`} data-column={status} aria-label={name}>
              <h2>
                {name} <span className="count">{column.length}</span>
              </h2>
              <ul className="cards">
                {column.map((card) => (
                  <li key={card.id} data-card={card.id} className={drag?.id === card.id ? 'lifted-source' : ''}>
                    {target && target.beforeId === card.id && <div className="drop-line" />}
                    <Card
                      card={card}
                      onPointerDown={onPointerDown(card)}
                      onOpen={() => {
                        if (!justDragged.current) openTask(card.id)
                      }}
                    />
                  </li>
                ))}
                {target && target.beforeId === null && <li className="drop-line" />}
              </ul>
              <AddCard parent={task} status={status} />
            </section>
          )
        })}
      </div>
      {editColumns && <ColumnsDialog board={task} onClose={() => setEditColumns(false)} />}
      {drag && dragged && (
        <div className="card ghost-card" style={{ width: drag.width, transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) rotate(2deg)` }} aria-hidden="true">
          <CardContent card={dragged} />
        </div>
      )}
    </div>
  )
}

function CardContent({ card }: { card: Task }) {
  const now = today()
  return (
    <>
      <span className="card-title">{card.title}</span>
      {(card.due || card.priority) && (
        <span className="task-meta">
          {card.priority && (
            <span className={`meta-item prio-text-${card.priority}`}>
              <Icon name="flag" size={13} />P{card.priority}
            </span>
          )}
          {card.due && (
            <span className={`meta-item${card.due < now && card.status !== 'done' ? ' late' : ''}`}>
              <Icon name="today" size={13} />
              {formatDay(card.due, now)}
              {card.time && ` ${card.time}`}
            </span>
          )}
        </span>
      )}
    </>
  )
}

function Card({ card, onPointerDown, onOpen }: { card: Task; onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void; onOpen: () => void }) {
  return (
    <button type="button" className={`card card-body${card.status === 'done' ? ' done' : ''}`} onPointerDown={onPointerDown} onClick={onOpen} onContextMenu={(e) => e.preventDefault()}>
      <CardContent card={card} />
    </button>
  )
}

function AddCard({ parent, status }: { parent: Task; status: string }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  if (!open) {
    return (
      <button type="button" className="ghost add-card" onClick={() => setOpen(true)}>
        <Icon name="plus" size={16} /> Karte
      </button>
    )
  }
  return (
    <form
      className="add-card-form"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!title.trim()) return
        // Cards understand the same words as tasks: „Trailer schneiden Freitag p1“.
        const parsed = parseTask(title, today())
        const builtIn = status === 'open' || status === 'doing' || status === 'done'
        await createTask({
          title: parsed.title,
          due: parsed.due,
          time: parsed.time,
          priority: parsed.priority,
          parentId: parent.id,
          status: status === 'open' ? undefined : builtIn ? (status as 'doing' | 'done') : 'doing',
          column: builtIn ? undefined : status,
          doneAt: status === 'done' ? new Date().toISOString() : undefined,
        })
        setTitle('')
      }}
    >
      <input type="text" autoFocus value={title} placeholder="z. B. Trailer schneiden Freitag p1" aria-label="Titel der Karte" onChange={(e) => setTitle(e.target.value)} onBlur={() => !title.trim() && setOpen(false)} />
      <button type="submit" className="primary" disabled={!title.trim()}>
        Hinzufügen
      </button>
    </form>
  )
}
