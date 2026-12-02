import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { NavLink, useMatch, useNavigate } from 'react-router-dom'
import { useIsPhone } from './useIsPhone'
import { takeShared } from './share'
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
  const inListRef = () => {
    const match = /^#\/liste\/([^/?]+)/.exec(window.location.hash)
    return match && match[1] !== 'eingang' ? decodeURIComponent(match[1]) : undefined
  }
  const inSettings = useMatch('/einstellungen')
  const inBoard = useMatch('/board/:id')
  const navigate = useNavigate()
  const phone = useIsPhone()

  // Shared from another app: the phone shows it on its start page, a large screen in the window.
  useEffect(() => {
    if (phone) return
    const text = takeShared()
    if (text) setAdd({ text })
  }, [phone])

  // Esc closes the new-task window.
  useEffect(() => {
    if (!add) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setAdd(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [add])

  // Keys on a large screen: q or n new task, / search, h today, w week.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      const go: Record<string, () => void> = {
        q: () => setAdd({ categoryId: inListRef() }),
        n: () => setAdd({ categoryId: inListRef() }),
        '/': () => navigate('/suche'),
        h: () => navigate('/heute'),
        w: () => navigate('/woche'),
      }
      const action = go[event.key]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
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
          <NavLink to="/suche" className="nav-desktop">
            <Icon name="search" size={22} />
            <span>Suche</span>
          </NavLink>
          <NavLink to="/rueckblick" className="nav-desktop">
            <Icon name="chart" size={22} />
            <span>Rückblick</span>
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
