import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { TodoSnapshot } from '../app/useTodos'
import { googleCalendarUrl, downloadIcs } from '../calendar/links'
import { firstOccurrence, formatRepeat, today, weekdayOf } from '../lib/dates'
import { parseTask } from '../lib/nl'
import type { Repeat, Task } from '../model/types'
import { subtasksOf } from '../model/views'
import { deleteTask, setStatus, updateTask } from '../storage/records'
import { ConfirmDialog } from '../ui/Dialogs'
import { Icon } from '../ui/Icon'
import { useRestoreFocus } from '../ui/useRestoreFocus'
import { PriorityPicker, QuickAdd } from './QuickAdd'
import { CheckButton } from './TaskRow'

const PRESETS: { key: string; label: string; make: (due: string) => Repeat }[] = [
  { key: 'day', label: 'Jeden Tag', make: () => ({ every: 1, unit: 'day' }) },
  { key: 'workdays', label: 'Jeden Werktag', make: () => ({ every: 1, unit: 'day', workdays: true }) },
  { key: 'week', label: 'Jede Woche', make: (due) => ({ every: 1, unit: 'week', weekdays: [weekdayOf(due)] }) },
  { key: 'week2', label: 'Alle zwei Wochen', make: (due) => ({ every: 2, unit: 'week', weekdays: [weekdayOf(due)] }) },
  { key: 'month', label: 'Jeden Monat', make: () => ({ every: 1, unit: 'month' }) },
  { key: 'year', label: 'Jedes Jahr', make: () => ({ every: 1, unit: 'year' }) },
]

const TIMED_REMINDERS: [number | '', string][] = [
  ['', 'Zur Uhrzeit'],
  [10, '10 Minuten vorher'],
  [30, '30 Minuten vorher'],
  [60, '1 Stunde vorher'],
  [120, '2 Stunden vorher'],
  [1440, '1 Tag vorher'],
]

/** Whole-day events count from midnight: 360 minutes before is 18:00 the day before. */
const DAY_REMINDERS: [number | '', string][] = [
  ['', 'Wie im Kalender eingestellt'],
  [360, 'Am Vortag um 18 Uhr'],
  [900, 'Am Vortag um 9 Uhr'],
  [2340, 'Zwei Tage vorher um 9 Uhr'],
]

export function TaskSheet({ taskId, data, onClose }: { taskId: string; data: TodoSnapshot; onClose: () => void }) {
  const task = data.tasks.find((t) => t.id === taskId)
  const sheet = useRef<HTMLDivElement>(null)
  useRestoreFocus(sheet)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  useEffect(() => {
    if (data.loaded && !task) onClose()
  }, [data.loaded, task, onClose])
  if (!task) return null

  return (
    <div className="dialog-backdrop sheet-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={task.title} ref={sheet}>
        <TaskEditor key={task.id} task={task} data={data} onClose={onClose} />
      </div>
    </div>
  )
}

function TaskEditor({ task, data, onClose }: { task: Task; data: TodoSnapshot; onClose: () => void }) {
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [when, setWhen] = useState('')
  const [whenMessage, setWhenMessage] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const navigate = useNavigate()
  const subs = subtasksOf(task, data.tasks)
  const parent = task.parentId ? data.tasks.find((t) => t.id === task.parentId) : undefined
  const save = (patch: Partial<Task>) => void updateTask(task, patch)

  const applyWhen = () => {
    if (!when.trim()) return
    const parsed = parseTask(when, today())
    if (!parsed.due && !parsed.time && !parsed.repeat) {
      setWhenMessage('Das habe ich nicht verstanden. Versuch z. B. „jeden Montag um 9“ oder „am 24.12.“.')
      return
    }
    save({ due: parsed.due ?? task.due ?? today(), time: parsed.time ?? (parsed.due ? undefined : task.time), repeat: parsed.repeat ?? (parsed.due ? undefined : task.repeat) })
    setWhen('')
    setWhenMessage(null)
  }

  const presetKey = (() => {
    const r = task.repeat
    if (!r) return ''
    if (r.workdays) return 'workdays'
    if (r.unit === 'week' && r.every <= 2 && (r.weekdays?.length ?? 1) === 1) return r.every === 1 ? 'week' : 'week2'
    if (r.every === 1) return { day: 'day', month: 'month', year: 'year', week: 'week' }[r.unit]
    return 'custom'
  })()

  return (
    <>
      <div className="sheet-head">
        <CheckButton task={task} all={data.tasks} />
        <input
          className="sheet-title"
          type="text"
          aria-label="Titel"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => title.trim() && title !== task.title && save({ title: title.trim() })}
          onKeyDown={(event) => event.key === 'Enter' && (event.target as HTMLInputElement).blur()}
        />
        <button type="button" className="icon-button ghost" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" size={20} />
        </button>
      </div>
      {parent && <p className="muted small sheet-parent">Unteraufgabe von „{parent.title}“</p>}

      <div className="sheet-body">
        <div className="field">
          <span>Wann (in Worten)</span>
          <div className="when-line">
            <input
              type="text"
              value={when}
              placeholder="z. B. jeden Montag um 9, morgen 15 Uhr"
              onChange={(event) => setWhen(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  applyWhen()
                }
              }}
            />
            <button type="button" onClick={applyWhen} disabled={!when.trim()}>
              Übernehmen
            </button>
          </div>
          {whenMessage && <p className="status-error small">{whenMessage}</p>}
        </div>

        <div className="field-row">
          <label className="field">
            <span>Datum</span>
            <input type="date" value={task.due ?? ''} onChange={(event) => save({ due: event.target.value || undefined, ...(event.target.value ? {} : { repeat: undefined }) })} />
          </label>
          <label className="field">
            <span>Uhrzeit</span>
            <input
              type="time"
              value={task.time ?? ''}
              disabled={!task.due}
              onChange={(event) => save({ time: event.target.value || undefined, ...(!!event.target.value !== !!task.time ? { remind: undefined } : {}) })}
            />
          </label>
        </div>

        {task.due && (
          <label className="field">
            <span>Erinnerung im Kalender</span>
            <select value={task.remind ?? ''} onChange={(event) => save({ remind: event.target.value === '' ? undefined : Number(event.target.value) })}>
              {(task.time ? TIMED_REMINDERS : DAY_REMINDERS).map(([value, label]) => (
                <option key={label} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="field">
          <span>Wiederholen</span>
          <select
            value={presetKey}
            onChange={(event) => {
              const preset = PRESETS.find((p) => p.key === event.target.value)
              if (!preset) return save({ repeat: undefined })
              const due = task.due ?? today()
              const repeat = preset.make(due)
              save({ repeat, due: firstOccurrence(repeat, due) })
            }}
          >
            <option value="">Nicht wiederholen</option>
            {PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            {presetKey === 'custom' && task.repeat && <option value="custom">{formatRepeat(task.repeat)}</option>}
          </select>
        </label>
        {task.repeat && (
          <p className="muted small">
            {formatRepeat(task.repeat)}. Beim Abhaken wird die nächste Aufgabe angelegt.
          </p>
        )}

        <div className="field">
          <span>Priorität</span>
          <PriorityPicker value={task.priority} onChange={(priority) => save({ priority })} />
        </div>

        {!task.parentId && (
          <label className="field">
            <span>Liste</span>
            <select value={task.categoryId ?? ''} onChange={(event) => save({ categoryId: event.target.value || undefined, sectionId: undefined })}>
              <option value="">Eingang</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {!task.parentId && data.sections.some((x) => x.categoryId === task.categoryId) && (
          <label className="field">
            <span>Abschnitt</span>
            <select value={task.sectionId ?? ''} onChange={(event) => save({ sectionId: event.target.value || undefined })}>
              <option value="">Ohne Abschnitt</option>
              {data.sections
                .filter((x) => x.categoryId === task.categoryId)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
        )}

        {!task.parentId && (
          <section className="subtasks" aria-labelledby={`subs-${task.id}`}>
            <div className="subtasks-head">
              <h3 id={`subs-${task.id}`}>Unteraufgaben</h3>
              <label className="check-field">
                <input type="checkbox" checked={!!task.board} onChange={(event) => save({ board: event.target.checked ? true : undefined })} />
                Als Board
              </label>
            </div>
            {task.board ? (
              <button
                type="button"
                className="open-board"
                onClick={() => {
                  onClose()
                  navigate(`/board/${task.id}`)
                }}
              >
                <Icon name="board" size={18} />
                Board öffnen ({subs.length} Karten)
              </button>
            ) : (
              <ul className="sub-list">
                {subs.map((sub) => (
                  <SubtaskRow key={sub.id} sub={sub} all={data.tasks} />
                ))}
              </ul>
            )}
            {!task.board && <QuickAdd categories={data.categories} defaults={{ parentId: task.id }} placeholder="Unteraufgabe hinzufügen" />}
          </section>
        )}

        <label className="field">
          <span>Notiz</span>
          <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => notes !== (task.notes ?? '') && save({ notes: notes || undefined })} />
        </label>

        {task.due && (
          <div className="field">
            <span>Kalender</span>
            <div className="button-row">
              <a className="button" href={googleCalendarUrl(task)} target="_blank" rel="noreferrer">
                <Icon name="calendarPlus" size={18} />
                Google Kalender
              </a>
              <button type="button" onClick={() => downloadIcs(task)}>
                <Icon name="calendarPlus" size={18} />
                .ics (Apple, Outlook)
              </button>
            </div>
          </div>
        )}

        <div className="sheet-actions">
          {task.status !== 'done' && (
            <button type="button" onClick={() => void setStatus(task, task.status === 'doing' ? 'open' : 'doing', data.tasks)}>
              {task.status === 'doing' ? 'Nicht mehr in Arbeit' : 'In Arbeit'}
            </button>
          )}
          <button type="button" className="ghost danger" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" size={18} />
            Löschen
          </button>
        </div>
      </div>
      {confirmDelete && (
        <ConfirmDialog
          message={`„${task.title}“ löschen?`}
          detail={subs.length > 0 ? `Die ${subs.length} Unteraufgaben werden mit gelöscht.` : undefined}
          confirmLabel="Löschen"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false)
            void deleteTask(task, data.tasks)
            onClose()
          }}
        />
      )}
    </>
  )
}

function SubtaskRow({ sub, all }: { sub: Task; all: Task[] }) {
  const [title, setTitle] = useState(sub.title)
  useEffect(() => setTitle(sub.title), [sub.title])
  return (
    <li className={`sub-row${sub.status === 'done' ? ' done' : ''}`}>
      <CheckButton task={sub} all={all} />
      <input
        type="text"
        aria-label="Unteraufgabe"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => title.trim() && title !== sub.title && void updateTask(sub, { title: title.trim() })}
        onKeyDown={(event) => event.key === 'Enter' && (event.target as HTMLInputElement).blur()}
      />
      <button type="button" className="icon-button ghost" aria-label={`${sub.title} löschen`} onClick={() => void deleteTask(sub, all)}>
        <Icon name="close" size={16} />
      </button>
    </li>
  )
}
