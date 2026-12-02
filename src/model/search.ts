import { addDays, endOfWeek, today as todayFn } from '../lib/dates'
import type { Category, Task } from './types'
import { compareTasks } from './views'

export interface Query {
  words: string[]
  priority?: number
  categories: string[]
  when?: 'heute' | 'woche' | 'überfällig' | 'ohne datum' | 'morgen'
  done?: boolean
  repeat?: boolean
}

const WHEN: Record<string, Query['when']> = {
  heute: 'heute',
  morgen: 'morgen',
  woche: 'woche',
  'diese woche': 'woche',
  überfällig: 'überfällig',
  'ohne datum': 'ohne datum',
}

/**
 * „p1 #gamedev diese woche“, „trailer“, „überfällig“, „erledigt“, „wiederkehrend“.
 * Everything that is not a filter word is searched in title and note.
 */
export function parseQuery(input: string): Query {
  let rest = ` ${input.toLowerCase()} `
  const query: Query = { words: [], categories: [] }
  rest = rest.replace(/\s(?:p|!)([123])(?=\s)/g, (_m, p: string) => ((query.priority = Number(p)), ' '))
  rest = rest.replace(/\s#([\p{L}\d_-]+)(?=\s)/gu, (_m, c: string) => (query.categories.push(c), ' '))
  for (const [word, when] of Object.entries(WHEN).sort((a, b) => b[0].length - a[0].length)) {
    const pattern = new RegExp(`\\s${word}(?=\\s)`)
    if (pattern.test(rest)) {
      query.when = when
      rest = rest.replace(pattern, ' ')
      break
    }
  }
  rest = rest.replace(/\s(erledigt|abgehakt)(?=\s)/, () => ((query.done = true), ' '))
  rest = rest.replace(/\s(offen)(?=\s)/, () => ((query.done = false), ' '))
  rest = rest.replace(/\s(wiederkehrend|wiederholt)(?=\s)/, () => ((query.repeat = true), ' '))
  query.words = rest.split(/\s+/).filter(Boolean)
  return query
}

export function isEmpty(query: Query): boolean {
  return !query.words.length && !query.priority && !query.categories.length && !query.when && query.done === undefined && !query.repeat
}

/** Tasks that fit the query, open ones first. Subtasks count too. */
export function search(tasks: Task[], categories: Category[], query: Query, now = todayFn()): Task[] {
  const lists = query.categories.map((word) => categories.filter((c) => c.name.toLowerCase().startsWith(word)).map((c) => c.id)).flat()
  if (query.categories.includes('eingang')) lists.push('')
  const parents = new Map(tasks.map((t) => [t.id, t]))
  const weekEnd = endOfWeek(now)
  return tasks
    .filter((task) => {
      const listOf = (task.parentId ? parents.get(task.parentId)?.categoryId : task.categoryId) ?? ''
      if (query.categories.length && !lists.includes(listOf)) return false
      if (query.priority && task.priority !== query.priority) return false
      if (query.done !== undefined && (task.status === 'done') !== query.done) return false
      if (query.repeat && !task.repeat) return false
      switch (query.when) {
        case 'heute':
          if (task.due !== now) return false
          break
        case 'morgen':
          if (task.due !== addDays(now, 1)) return false
          break
        case 'woche':
          if (!task.due || task.due > weekEnd) return false
          break
        case 'überfällig':
          if (!task.due || task.due >= now || task.status === 'done') return false
          break
        case 'ohne datum':
          if (task.due) return false
          break
      }
      const text = `${task.title} ${task.notes ?? ''}`.toLowerCase()
      return query.words.every((word) => text.includes(word))
    })
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || compareTasks(a, b))
}
