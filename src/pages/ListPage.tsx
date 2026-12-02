import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import type { Section, Task } from '../model/types'
import { tasksInList } from '../model/views'
import { deleteSection, reorderSections, saveSection } from '../storage/records'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { QuickAdd } from '../tasks/QuickAdd'
import { TaskList } from '../tasks/TaskRow'
import { ConfirmDialog, PromptDialog } from '../ui/Dialogs'
import { Icon } from '../ui/Icon'

const openFirst = (tasks: Task[]) => [...tasks.filter((t) => t.status !== 'done'), ...tasks.filter((t) => t.status === 'done')]

export function ListPage({ data }: { data: TodoSnapshot }) {
  const { id = 'eingang' } = useParams()
  const { openTask, openAdd } = useSheet()
  const [naming, setNaming] = useState<Section | 'new' | null>(null)
  const [removing, setRemoving] = useState<Section | null>(null)
  const category = data.categories.find((c) => c.id === id)
  if (id !== 'eingang' && !category) return <Navigate to="/listen" replace />
  const tasks = tasksInList(data.tasks, id)
  const sections = category ? data.sections.filter((s) => s.categoryId === category.id) : []
  const known = new Set(sections.map((s) => s.id))
  const loose = tasks.filter((t) => !t.sectionId || !known.has(t.sectionId))

  const move = (index: number, by: number) => {
    const next = [...sections]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    void reorderSections(next)
  }

  return (
    <div className="page">
      <header className="page-head">
        {category && <span className="cat-dot big" style={{ background: category.color }} />}
        <h1>{category?.name ?? 'Eingang'}</h1>
        <CleanUpButton tasks={tasks} all={data.tasks} />
      </header>
      <QuickAdd categories={data.categories} defaults={{ categoryId: category?.id }} placeholder={`Aufgabe in „${category?.name ?? 'Eingang'}“`} />
      <TaskList
        tasks={openFirst(loose)}
        all={data.tasks}
        categories={data.categories}
        showCategory={false}
        onOpen={(t) => openTask(t.id)}
        empty={sections.length ? undefined : 'Hier ist noch nichts. Schreib oben deine erste Aufgabe hinein.'}
      />
      {sections.map((section, index) => {
        const inside = tasks.filter((t) => t.sectionId === section.id)
        return (
          <section key={section.id} className="list-section" aria-label={section.name}>
            <div className="day-head section-head">
              <h2 className="section-title">
                {section.name} <span className="count">{inside.filter((t) => t.status !== 'done').length || ''}</span>
              </h2>
              <div className="section-tools">
                <button type="button" className="icon-button ghost" aria-label={`Aufgabe in ${section.name}`} onClick={() => openAdd({ categoryId: category!.id, sectionId: section.id })}>
                  <Icon name="plus" size={18} />
                </button>
                <button type="button" className="icon-button ghost" aria-label={`${section.name} nach oben`} disabled={index === 0} onClick={() => move(index, -1)}>
                  <Icon name="up" size={18} />
                </button>
                <button type="button" className="icon-button ghost" aria-label={`${section.name} nach unten`} disabled={index === sections.length - 1} onClick={() => move(index, 1)}>
                  <Icon name="down" size={18} />
                </button>
                <button type="button" className="icon-button ghost" aria-label={`${section.name} umbenennen`} onClick={() => setNaming(section)}>
                  <Icon name="note" size={18} />
                </button>
                <button type="button" className="icon-button ghost" aria-label={`${section.name} entfernen`} onClick={() => setRemoving(section)}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            </div>
            <TaskList tasks={openFirst(inside)} all={data.tasks} categories={data.categories} showCategory={false} onOpen={(t) => openTask(t.id)} empty="Noch leer." />
          </section>
        )
      })}
      {category && (
        <button type="button" className="ghost add-link add-section" onClick={() => setNaming('new')}>
          <Icon name="section" size={18} /> Abschnitt hinzufügen
        </button>
      )}
      {naming && category && (
        <PromptDialog
          heading={naming === 'new' ? 'Neuer Abschnitt' : 'Abschnitt umbenennen'}
          initialValue={naming === 'new' ? '' : naming.name}
          confirmLabel="Speichern"
          onCancel={() => setNaming(null)}
          onConfirm={(name) => {
            if (name.trim()) void saveSection(naming === 'new' ? { name, categoryId: category.id } : { ...naming, name }, sections.length)
            setNaming(null)
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          message={`Abschnitt „${removing.name}“ entfernen?`}
          detail="Die Aufgaben darin bleiben in der Liste, nur ohne Überschrift."
          confirmLabel="Entfernen"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            void deleteSection(removing, data.tasks)
            setRemoving(null)
          }}
        />
      )}
    </div>
  )
}
