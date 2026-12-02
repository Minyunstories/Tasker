import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { TodoSnapshot } from '../app/useTodos'
import { CalendarError, mirror, storedToken } from './google'

export type CalendarState = 'off' | 'needs-login' | 'pending' | 'running' | 'idle' | 'error'

interface Status {
  state: CalendarState
  message?: string
  last?: number
}

let status: Status = { state: 'off' }
const listeners = new Set<() => void>()
let runNow: (() => void) | null = null

function set(next: Status) {
  status = next
  for (const listener of listeners) listener()
}

export function useCalendarStatus(): Status & { run: () => void } {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => status,
  )
  return { ...current, run: () => runNow?.() }
}

/**
 * Keeps the Google calendar in line with the tasks: a few seconds after each change, while the
 * app is open on a device that is signed in to Google (a sign-in lasts about an hour).
 */
export function useCalendarMirror(data: TodoSnapshot, delay = 4000): void {
  const latest = useRef(data)
  latest.current = data
  const running = useRef(false)
  const again = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const enabled = !!data.calendar?.enabled && !!data.calendar.calendarId && !!data.calendar.clientId

  useEffect(() => {
    if (!enabled) {
      runNow = null
      set({ state: 'off' })
      return
    }
    const run = async () => {
      const { calendar, tasks, categories } = latest.current
      if (!calendar?.calendarId) return
      const token = storedToken()
      if (!token) return set({ ...status, state: 'needs-login' })
      if (running.current) {
        again.current = true
        return
      }
      running.current = true
      set({ ...status, state: 'running' })
      try {
        await mirror(token, calendar.calendarId, tasks, categories)
        set({ state: 'idle', last: Date.now() })
      } catch (error) {
        const kind = error instanceof CalendarError ? error.kind : 'other'
        if (kind === 'auth') set({ ...status, state: 'needs-login' })
        else set({ ...status, state: 'error', message: kind === 'offline' ? 'Google ist gerade nicht erreichbar.' : kind === 'not-found' ? 'Der Kalender „Aufgaben“ wurde nicht gefunden. Richte ihn in den Einstellungen neu ein.' : 'Der Kalender konnte nicht abgeglichen werden.' })
      } finally {
        running.current = false
      }
      if (again.current) {
        again.current = false
        void run()
      }
    }
    runNow = () => void run()
    void run()
    const onVisible = () => document.visibilityState === 'visible' && void run()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      runNow = null
      clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled])

  // Each change of the tasks: run a little later, so quick edits go together.
  useEffect(() => {
    if (!enabled || !data.loaded) return
    if (status.state === 'idle') set({ ...status, state: 'pending' })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => runNow?.(), delay)
  }, [data.tasks, data.categories, enabled, data.loaded, delay])
}
