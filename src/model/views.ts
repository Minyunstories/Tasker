import { addDays, endOfWeek } from '../lib/dates'
import type { Task } from './types'

/** Date first (none last), then time, then priority, then the order they were made in. */
export function compareTasks(a: Task, b: Task): number {
  if ((a.due ?? '9999') !== (b.due ?? '9999')) return (a.due ?? '9999') < (b.due ?? '9999') ? -1 : 1
  if ((a.time ?? '99') !== (b.time ?? '99')) return (a.time ?? '99') < (b.time ?? '99') ? -1 : 1
  if ((a.priority ?? 4) !== (b.priority ?? 4)) return (a.priority ?? 4) - (b.priority ?? 4)
  return a.order - b.order
}

/** For lists without dates in mind (subtasks, board columns): only the order. */
export function compareOrder(a: Task, b: Task): number {
  return a.order - b.order || (a.id < b.id ? -1 : 1)
}

export function subtasksOf(task: Task, all: Task[]): Task[] {
  return all.filter((t) => t.parentId === task.id).sort(compareOrder)
}

export function topLevel(all: Task[]): Task[] {
  return all.filter((t) => !t.parentId)
}

/** The tasks of one list. 'eingang' is the inbox (no category). */
export function tasksInList(all: Task[], listId: string): Task[] {
  return topLevel(all)
    .filter((t) => (listId === 'eingang' ? !t.categoryId : t.categoryId === listId))
    .sort(compareTasks)
}

export function overdue(all: Task[], today: string): Task[] {
  return all.filter((t) => t.due && t.due < today && t.status !== 'done').sort(compareTasks)
}

export function dueOn(all: Task[], day: string): Task[] {
  return all.filter((t) => t.due === day).sort(compareTasks)
}

/** Today up to Sunday. On a weekend the next week is shown too, so the view is never nearly empty. */
export function weekDays(today: string): string[] {
  let last = endOfWeek(today)
  if (last < addDays(today, 2)) last = addDays(last, 7)
  const days: string[] = []
  for (let day = today; day <= last; day = addDays(day, 1)) days.push(day)
  return days
}

/** Checked tasks among these and the subtasks under them: what „Aufräumen“ would remove. */
export function doneIn(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.status === 'done')
}
