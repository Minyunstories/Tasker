import { useEffect, useState } from 'react'
import { CHANGED_EVENT, listLive, SYNCED_EVENT } from '../storage/db'
import { ensureStarterCategories } from '../storage/records'
import type { Category, Pref, Section, Task } from '../model/types'

export interface TodoSnapshot {
  loaded: boolean
  categories: Category[]
  /** All tasks that are not cleaned up, subtasks included. */
  tasks: Task[]
  /** Cleaned up with „Aufräumen“: only for the look back. */
  archived: Task[]
  sections: Section[]
  /** The shared calendar settings, if any. */
  calendar?: Pref
}

const EMPTY: TodoSnapshot = { loaded: false, categories: [], tasks: [], archived: [], sections: [] }

async function load(): Promise<TodoSnapshot> {
  const [categories, all, prefs, sections] = await Promise.all([listLive('categories'), listLive('tasks'), listLive('prefs'), listLive('sections')])
  return {
    loaded: true,
    categories: categories.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de')),
    tasks: all.filter((t) => !t.archived),
    archived: all.filter((t) => t.archived),
    sections: sections.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de')),
    calendar: prefs.find((p) => p.id === 'calendar'),
  }
}

/** Everything that is not deleted, fresh after every change here or from another device. */
export function useTodos(): TodoSnapshot {
  const [data, setData] = useState<TodoSnapshot>(EMPTY)
  useEffect(() => {
    let alive = true
    let version = 0
    const refresh = () => {
      const mine = ++version
      void load().then((next) => {
        if (alive && mine === version) setData(next)
      })
    }
    void ensureStarterCategories().then(refresh)
    window.addEventListener(CHANGED_EVENT, refresh)
    window.addEventListener(SYNCED_EVENT, refresh)
    return () => {
      alive = false
      window.removeEventListener(CHANGED_EVENT, refresh)
      window.removeEventListener(SYNCED_EVENT, refresh)
    }
  }, [])
  return data
}
