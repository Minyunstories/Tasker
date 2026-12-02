import { useState } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { CATEGORY_COLORS, type Category } from '../model/types'
import { deleteCategory, reorderCategories, saveCategory } from '../storage/records'
import { ConfirmDialog, PromptDialog } from '../ui/Dialogs'
import { Icon } from '../ui/Icon'

export function CategoriesSection({ data }: { data: TodoSnapshot }) {
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [removing, setRemoving] = useState<Category | null>(null)
  const list = data.categories

  const move = (index: number, by: number) => {
    const next = [...list]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    void reorderCategories(next)
  }

  return (
    <section className="settings-section" aria-labelledby="cat-heading">
      <h2 id="cat-heading">Listen</h2>
      <p className="muted small">Deine Kategorien, z. B. Privat, Gamedev, Arbeit. Aufgaben ohne Liste landen im Eingang.</p>
      <ul className="cat-list">
        {list.map((c, index) => (
          <li key={c.id} className="cat-row">
            <button
              type="button"
              className="color-dot"
              style={{ background: c.color }}
              aria-label={`Farbe von ${c.name} wechseln`}
              onClick={() => void saveCategory({ ...c, color: CATEGORY_COLORS[(CATEGORY_COLORS.indexOf(c.color as never) + 1) % CATEGORY_COLORS.length] }, list.length)}
            />
            <button type="button" className="ghost cat-name" onClick={() => setEditing(c)}>
              {c.name}
            </button>
            <button type="button" className="icon-button ghost" aria-label={`${c.name} nach oben`} disabled={index === 0} onClick={() => move(index, -1)}>
              <Icon name="up" size={18} />
            </button>
            <button type="button" className="icon-button ghost" aria-label={`${c.name} nach unten`} disabled={index === list.length - 1} onClick={() => move(index, 1)}>
              <Icon name="down" size={18} />
            </button>
            <button type="button" className="icon-button ghost" aria-label={`${c.name} löschen`} onClick={() => setRemoving(c)}>
              <Icon name="trash" size={18} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="add-link ghost" onClick={() => setEditing('new')}>
        <Icon name="plus" size={18} /> Neue Liste
      </button>
      {editing && (
        <PromptDialog
          heading={editing === 'new' ? 'Neue Liste' : 'Liste umbenennen'}
          initialValue={editing === 'new' ? '' : editing.name}
          confirmLabel="Speichern"
          onCancel={() => setEditing(null)}
          onConfirm={(name) => {
            if (name.trim()) void saveCategory(editing === 'new' ? { name } : { ...editing, name }, list.length)
            setEditing(null)
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          message={`Liste „${removing.name}“ löschen?`}
          detail="Die Aufgaben darin wandern in den Eingang."
          confirmLabel="Löschen"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            void deleteCategory(removing, data.tasks, data.sections)
            setRemoving(null)
          }}
        />
      )}
    </section>
  )
}
