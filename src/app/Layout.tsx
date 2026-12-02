import { useCallback, useState, type ReactNode } from 'react'
import { NavLink, useMatch } from 'react-router-dom'
import { SyncBadge } from '../sync/SyncBadge'
import { CalendarBadge } from '../calendar/CalendarBadge'
import { QuickAdd, type AddDefaults } from '../tasks/QuickAdd'
import { TaskSheet } from '../tasks/TaskSheet'
import { Icon } from '../ui/Icon'
import { SheetContext } from './TaskSheetContext'
import type { TodoSnapshot } from './useTodos'
import { tasksInList } from '../model/views'
import './layout.css'
import '../tasks/tasks.css'

export function Layout({ data, children }: { data: TodoSnapshot; children: ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null)
  const [add, setAdd] = useState<AddDefaults | null>(null)
  const openTask = useCallback((id: string) => setTaskId(id), [])
  const openAdd = useCallback((defaults: AddDefaults = {}) => setAdd(defaults), [])
  const closeTask = useCallback(() => setTaskId(null), [])
  const onNew = useMatch('/')
  const inList = useMatch('/liste/:id')?.params.id
  const inSettings = useMatch('/einstellungen')
  const inBoard = useMatch('/board/:id')
  const count = (id: string) => tasksInList(data.tasks, id).filter((t) => t.status !== 'done').length

  return (
    <SheetContext.Provider value={{ openTask, openAdd }}>
      <div className="layout">
        <nav className="nav" aria-label="Bereiche">
          <span className="brand">Aufgaben</span>
          <NavLink to="/" end className="nav-entry">
            <Icon name="plus" size={22} />
            <span>Neu</span>
          </NavLink>
          <NavLink to="/heute">
            <Icon name="today" size={22} />
            <span>Heute</span>
          </NavLink>
          <NavLink to="/woche">
            <Icon name="week" size={22} />
            <span>Woche</span>
          </NavLink>
          <NavLink to="/listen" className="nav-lists">
            <Icon name="lists" size={22} />
            <span>Listen</span>
          </NavLink>
          <div className="nav-categories">
            <span className="nav-heading">Listen</span>
            <NavLink to="/liste/eingang">
              <Icon name="inbox" size={20} />
              <span>Eingang</span>
              <span className="count">{count('eingang') || ''}</span>
            </NavLink>
            {data.categories.map((c) => (
              <NavLink key={c.id} to={`/liste/${c.id}`}>
                <span className="cat-dot" style={{ background: c.color }} />
                <span>{c.name}</span>
                <span className="count">{count(c.id) || ''}</span>
              </NavLink>
            ))}
          </div>
          <NavLink to="/einstellungen" className="nav-settings">
            <Icon name="settings" size={22} />
            <span>Einstellungen</span>
          </NavLink>
          <div className="nav-status">
            <CalendarBadge data={data} />
            <SyncBadge />
          </div>
        </nav>
        <main className="main">{children}</main>
        {!onNew && !inSettings && !inBoard && (
          <button className="fab primary" aria-label="Neue Aufgabe" onClick={() => openAdd({ categoryId: inList && inList !== 'eingang' ? inList : undefined })}>
            <Icon name="plus" size={26} />
          </button>
        )}
      </div>
      {taskId && <TaskSheet taskId={taskId} data={data} onClose={closeTask} />}
      {add && (
        <div className="dialog-backdrop sheet-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAdd(null)}>
          <div className="sheet add-sheet" role="dialog" aria-modal="true" aria-label="Neue Aufgabe">
            <div className="sheet-head">
              <h2>Neue Aufgabe</h2>
              <button type="button" className="icon-button ghost" aria-label="Schließen" onClick={() => setAdd(null)}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <QuickAdd categories={data.categories} defaults={add} autoFocus onSaved={() => setAdd(null)} />
          </div>
        </div>
      )}
    </SheetContext.Provider>
  )
}
