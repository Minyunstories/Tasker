import { useState } from 'react'
import type { BoardColumn, Task } from '../model/types'
import { boardColumns, newId, saveColumns } from '../storage/records'
import { Icon } from '../ui/Icon'

/** Rename, add, sort and remove the columns of one board. „Offen“ and the last column („Erledigt“) stay. */
export function ColumnsDialog({ board, onClose }: { board: Task; onClose: () => void }) {
  const [columns, setColumns] = useState<BoardColumn[]>(() => boardColumns(board).map((c) => ({ ...c })))
  const move = (index: number, by: number) => {
    const next = [...columns]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    setColumns(next)
  }
  const fixed = (c: BoardColumn) => c.id === 'open' || c.id === 'done'

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dialog columns-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Spalten bearbeiten"
        onSubmit={(event) => {
          event.preventDefault()
          // „Offen“ first and „Erledigt“ last, so new cards and checked cards always have their place.
          const middle = columns.filter((c) => !fixed(c))
          const open = columns.find((c) => c.id === 'open')!
          const done = columns.find((c) => c.id === 'done')!
          const cleaned = [open, ...middle, done].map((c) => ({ ...c, name: c.name.trim() || 'Ohne Namen' }))
          void saveColumns(board, cleaned)
          onClose()
        }}
      >
        <h2>Spalten</h2>
        <p className="muted small">„Offen“ steht immer vorne, die letzte Spalte zählt als erledigt. Dazwischen kannst du eigene Spalten anlegen.</p>
        <ul className="column-edit-list">
          {columns.map((c, index) => (
            <li key={c.id}>
              <input
                type="text"
                aria-label="Name der Spalte"
                value={c.name}
                onChange={(e) => setColumns(columns.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))}
              />
              {!fixed(c) && (
                <>
                  <button type="button" className="icon-button ghost" aria-label={`${c.name} nach vorne`} disabled={index <= 1} onClick={() => move(index, -1)}>
                    <Icon name="prev" size={18} />
                  </button>
                  <button type="button" className="icon-button ghost" aria-label={`${c.name} nach hinten`} disabled={index >= columns.length - 2} onClick={() => move(index, 1)}>
                    <Icon name="next" size={18} />
                  </button>
                  <button type="button" className="icon-button ghost" aria-label={`${c.name} entfernen`} onClick={() => setColumns(columns.filter((x) => x.id !== c.id))}>
                    <Icon name="trash" size={18} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="ghost add-link"
          onClick={() => {
            const next = [...columns]
            next.splice(next.length - 1, 0, { id: `c${newId().slice(0, 8)}`, name: 'Neue Spalte' })
            setColumns(next)
          }}
        >
          <Icon name="plus" size={18} /> Spalte hinzufügen
        </button>
        <p className="muted small">Karten aus einer entfernten Spalte wandern nach „Offen“.</p>
        <div className="dialog-actions">
          <button type="button" className="ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="primary">
            Speichern
          </button>
        </div>
      </form>
    </div>
  )
}
