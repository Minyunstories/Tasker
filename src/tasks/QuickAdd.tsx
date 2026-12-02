import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { formatDay, formatRepeat, today } from '../lib/dates'
import { parseTask } from '../lib/nl'
import type { Category, Priority, Repeat } from '../model/types'
import { createTask } from '../storage/records'
import { Icon } from '../ui/Icon'

export interface AddDefaults {
  /** Text to start with, e.g. shared from another app. */
  text?: string
  sectionId?: string
  categoryId?: string
  due?: string
  parentId?: string
}

interface Props {
  categories: Category[]
  defaults?: AddDefaults
  /** The phone's start page: large, with every field in view. */
  big?: boolean
  autoFocus?: boolean
  placeholder?: string
  onSaved?: (title: string) => void
}

export function formatRemind(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? '1 Tag vorher' : `${minutes / 1440} Tage vorher`
  if (minutes % 60 === 0) return minutes === 60 ? '1 Std. vorher' : `${minutes / 60} Std. vorher`
  return `${minutes} Min. vorher`
}

function findCategory(categories: Category[], word: string | undefined): Category | undefined {
  if (!word) return undefined
  const w = word.toLowerCase()
  return categories.find((c) => c.name.toLowerCase() === w) ?? categories.find((c) => c.name.toLowerCase().startsWith(w))
}

/**
 * A new task in one line: „Zahnarzt anrufen morgen um 15 Uhr p1 #privat“. Date, time, repeat,
 * priority and category are read from the words and shown below; the pickers overrule them.
 */
export function QuickAdd({ categories, defaults = {}, big, autoFocus, placeholder, onSaved }: Props) {
  const [text, setText] = useState(defaults.text ?? '')
  const [literal, setLiteral] = useState(false)
  const [due, setDue] = useState<string | undefined>()
  const [time, setTime] = useState<string | undefined>()
  const [priority, setPriority] = useState<Priority | undefined>()
  const [categoryId, setCategoryId] = useState<string | undefined>(defaults.categoryId)
  const [repeatOff, setRepeatOff] = useState(false)
  const [more, setMore] = useState(!!big)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  useEffect(() => setCategoryId(defaults.categoryId), [defaults.categoryId])
  useEffect(() => {
    if (autoFocus) input.current?.focus()
  }, [autoFocus])

  const now = today()
  const parsed = useMemo(() => (literal ? null : parseTask(text, now)), [text, literal, now])
  const tagged = findCategory(categories, parsed?.category)
  const repeat: Repeat | undefined = repeatOff ? undefined : parsed?.repeat
  const finalDue = due ?? parsed?.due ?? defaults.due
  const finalTime = time ?? parsed?.time
  const finalPriority = priority ?? parsed?.priority
  const finalCategory = tagged?.id ?? categoryId
  let title = parsed ? parsed.title : text.trim()
  if (parsed?.category && !tagged) title = `${title} #${parsed.category}`
  const understood = !!parsed && parsed.found.length > 0 && parsed.title !== text.trim()

  const reset = () => {
    setText('')
    setLiteral(false)
    setDue(undefined)
    setTime(undefined)
    setPriority(undefined)
    setRepeatOff(false)
    setCategoryId(defaults.categoryId)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    await createTask({
      title: title.trim() || text.trim(),
      due: finalDue,
      time: finalDue ? finalTime : undefined,
      repeat: finalDue ? repeat : undefined,
      priority: finalPriority,
      remind: finalDue ? parsed?.remind : undefined,
      sectionId: defaults.parentId || finalCategory !== defaults.categoryId ? undefined : defaults.sectionId,
      categoryId: defaults.parentId ? undefined : finalCategory,
      parentId: defaults.parentId,
    })
    onSaved?.(title.trim() || text.trim())
    reset()
    input.current?.focus()
  }

  return (
    <form className={`quick-add${big ? ' big' : ''}`} onSubmit={submit}>
      <div className="quick-line">
        <label htmlFor={id} className="visually-hidden">
          Neue Aufgabe
        </label>
        <input
          id={id}
          ref={input}
          type="text"
          value={text}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder ?? 'Neue Aufgabe, z. B. „Müll raus jeden Montag um 19 Uhr“'}
          onChange={(event) => setText(event.target.value)}
        />
        {!big && !defaults.parentId && (
          <button type="button" className="icon-button ghost" aria-label="Mehr Angaben" aria-expanded={more} onClick={() => setMore((m) => !m)}>
            <Icon name="more" size={20} />
          </button>
        )}
        <button type="submit" className="primary add-button" disabled={!text.trim()} aria-label="Hinzufügen">
          <Icon name="plus" size={22} />
        </button>
      </div>

      {text.trim() && (finalDue || finalPriority || repeat || tagged || understood) && (
        <div className="chips" aria-live="polite">
          {finalDue && (
            <span className="chip">
              <Icon name="today" size={14} />
              {formatDay(finalDue, now)}
              {finalTime && ` · ${finalTime}`}
            </span>
          )}
          {finalDue && repeat && (
            <span className="chip">
              <Icon name="repeat" size={14} />
              {formatRepeat(repeat)}
              <button type="button" className="chip-x" aria-label="Wiederholung weglassen" onClick={() => setRepeatOff(true)}>
                <Icon name="close" size={12} />
              </button>
            </span>
          )}
          {finalDue && parsed?.remind !== undefined && (
            <span className="chip">
              <Icon name="bell" size={14} />
              {formatRemind(parsed.remind)}
            </span>
          )}
          {finalPriority && (
            <span className={`chip prio-chip-${finalPriority}`}>
              <Icon name="flag" size={14} />P{finalPriority}
            </span>
          )}
          {tagged && (
            <span className="chip">
              <span className="cat-dot" style={{ background: tagged.color }} />
              {tagged.name}
            </span>
          )}
          {understood && (
            <button type="button" className="chip chip-button" onClick={() => setLiteral(true)}>
              Als Text lassen
            </button>
          )}
        </div>
      )}

      {more && (
        <div className="quick-fields">
          <label className="field">
            <span>Datum</span>
            <input type="date" value={finalDue ?? ''} onChange={(event) => setDue(event.target.value || undefined)} />
          </label>
          <label className="field">
            <span>Uhrzeit</span>
            <input type="time" value={finalTime ?? ''} onChange={(event) => setTime(event.target.value || undefined)} />
          </label>
          {!defaults.parentId && (
            <label className="field">
              <span>Liste</span>
              <select value={finalCategory ?? ''} onChange={(event) => setCategoryId(event.target.value || undefined)}>
                <option value="">Eingang</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="field">
            <span>Priorität</span>
            <PriorityPicker value={finalPriority} onChange={setPriority} />
          </div>
        </div>
      )}
      {big && (
        <p className="muted small hint">
          Tipp: Schreib Datum und Wiederholung einfach dazu: „morgen um 15 Uhr“, „jeden Montag“, „alle zwei Wochen“, „am 24.12.“. Mit „p1“ wird es dringend, mit
          „#gamedev“ landet es in der Liste.
        </p>
      )}
    </form>
  )
}

export function PriorityPicker({ value, onChange }: { value: Priority | undefined; onChange: (value: Priority | undefined) => void }) {
  return (
    <div className="prio-picker" role="radiogroup" aria-label="Priorität">
      {([1, 2, 3] as Priority[]).map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={value === p}
          className={`prio-option prio-chip-${p}${value === p ? ' selected' : ''}`}
          onClick={() => onChange(value === p ? undefined : p)}
        >
          <Icon name="flag" size={15} />P{p}
        </button>
      ))}
      <button type="button" role="radio" aria-checked={!value} className={`prio-option${!value ? ' selected' : ''}`} onClick={() => onChange(undefined)}>
        Keine
      </button>
    </div>
  )
}
