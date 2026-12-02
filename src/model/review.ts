import { addDays, startOfWeek, toDay } from '../lib/dates'
import type { Task } from './types'

/** The local day a task was checked on. */
export function doneDay(task: Task): string | null {
  if (task.status !== 'done' || !task.doneAt) return null
  return toDay(new Date(task.doneAt))
}

export interface Review {
  /** Monday … Sunday of this week with the number checked that day. */
  days: { day: string; count: number }[]
  thisWeek: number
  lastWeek: number
  /** Days in a row, up to today (or yesterday), with at least one checked task. */
  streak: number
  byCategory: { categoryId: string; count: number }[]
  /** This week's checked tasks, newest first. */
  recent: Task[]
}

export function review(tasks: Task[], now: string): Review {
  const counts = new Map<string, number>()
  const done = tasks.filter((t) => doneDay(t))
  for (const t of done) counts.set(doneDay(t)!, (counts.get(doneDay(t)!) ?? 0) + 1)
  const monday = startOfWeek(now)
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i)
    return { day, count: counts.get(day) ?? 0 }
  })
  const between = (from: string, to: string) => done.filter((t) => doneDay(t)! >= from && doneDay(t)! <= to)
  const week = between(monday, addDays(monday, 6))
  let streak = 0
  let day = (counts.get(now) ?? 0) > 0 ? now : addDays(now, -1)
  while ((counts.get(day) ?? 0) > 0) {
    streak++
    day = addDays(day, -1)
  }
  const parents = new Map(tasks.map((t) => [t.id, t]))
  const perCategory = new Map<string, number>()
  for (const t of week) {
    const id = (t.parentId ? parents.get(t.parentId)?.categoryId : t.categoryId) ?? ''
    perCategory.set(id, (perCategory.get(id) ?? 0) + 1)
  }
  return {
    days,
    thisWeek: week.length,
    lastWeek: between(addDays(monday, -7), addDays(monday, -1)).length,
    streak,
    byCategory: [...perCategory].map(([categoryId, count]) => ({ categoryId, count })).sort((a, b) => b.count - a.count),
    recent: [...week].sort((a, b) => (a.doneAt! < b.doneAt! ? 1 : -1)),
  }
}
