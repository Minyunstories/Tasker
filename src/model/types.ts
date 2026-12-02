/** Every stored record. Deleting keeps a tombstone (deleted: true) so other devices learn of it. */
export interface Base {
  id: string
  /** ISO time of the last change; the newer one wins when two devices disagree. */
  updatedAt: string
  deleted?: true
}

export interface Category extends Base {
  name: string
  /** A colour from CATEGORY_COLORS. */
  color: string
  order: number
}

export type RepeatUnit = 'day' | 'week' | 'month' | 'year'

/**
 * How a task repeats. every 2 + week = every second week. weekdays (0 = Sunday … 6 = Saturday)
 * picks days within the week, e.g. „jeden Montag und Donnerstag“. workdays: Monday to Friday.
 */
export interface Repeat {
  every: number
  unit: RepeatUnit
  weekdays?: number[]
  workdays?: true
}

/** 1 is the most urgent. No priority: undefined. */
export type Priority = 1 | 2 | 3

/** Kanban columns. A task without status is open. */
export type Status = 'open' | 'doing' | 'done'

export interface Task extends Base {
  /** ISO time it was made; never changes, decides the file it is stored in. */
  createdAt: string
  title: string
  notes?: string
  /** Absent: the inbox („Eingang“). */
  categoryId?: string
  /** A subtask belongs to this task. Subtasks have no subtasks of their own. */
  parentId?: string
  priority?: Priority
  /** YYYY-MM-DD */
  due?: string
  /** HH:MM, only with a date. */
  time?: string
  repeat?: Repeat
  status?: Status
  /** ISO time it was checked. */
  doneAt?: string
  /** Shows the subtasks as a Kanban board. */
  board?: true
  order: number
  /** All occurrences of a repeating task share this id (the first task's id). */
  series?: string
}

/** Shared settings, the same on every device. id 'calendar': the Google calendar to fill. */
export interface Pref extends Base {
  /** OAuth client id of Christina's Google project (not secret). */
  clientId?: string
  /** The calendar „Aufgaben“ the app made. */
  calendarId?: string
  /** Off: no device writes into the calendar. */
  enabled?: boolean
}

export function live<T extends Base>(records: T[]): T[] {
  return records.filter((record) => !record.deleted)
}

export function isDone(task: Pick<Task, 'status'>): boolean {
  return task.status === 'done'
}

export const CATEGORY_COLORS = ['#3ddc97', '#5aa9ff', '#c48bff', '#ff8fb1', '#ffb454', '#f2e15a', '#4fd1c5', '#ff7a6b'] as const

export const STATUS_LABEL: Record<Status, string> = { open: 'Offen', doing: 'In Arbeit', done: 'Erledigt' }

export const PRIORITY_LABEL: Record<Priority, string> = { 1: 'Priorität 1', 2: 'Priorität 2', 3: 'Priorität 3' }
