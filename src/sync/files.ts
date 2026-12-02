import type { Base, Category, Pref, Section, Task } from '../model/types'

export interface AllRecords {
  categories: Category[]
  tasks: Task[]
  prefs: Pref[]
  sections: Section[]
}

export type StoreName = keyof AllRecords
export const RECORD_STORES: StoreName[] = ['categories', 'tasks', 'prefs', 'sections']

export const MARKER_PATH = 'aufgaben/.minyuntodo.json'
const CATEGORIES_PATH = 'aufgaben/kategorien.json'
const PREFS_PATH = 'aufgaben/einstellungen.json'
const SECTIONS_PATH = 'aufgaben/abschnitte.json'

function storeOf(path: string): StoreName | null {
  if (path === CATEGORIES_PATH) return 'categories'
  if (path === PREFS_PATH) return 'prefs'
  if (path === SECTIONS_PATH) return 'sections'
  if (/^aufgaben\/aufgaben\/\d{4}-\d{2}\.json$/.test(path)) return 'tasks'
  return null
}

/** Files the app manages. Everything else in the repository is left alone. */
export function classifyPath(path: string): boolean {
  return storeOf(path) !== null
}

/** JSON with sorted keys: the same record always gives the same text. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** The newer record wins. On equal time the larger text wins, so every device decides alike. */
export function mergeRecord<T extends Base>(mine: T | undefined, theirs: T): T
export function mergeRecord<T extends Base>(mine: T, theirs: T | undefined): T
export function mergeRecord<T extends Base>(mine: T | undefined, theirs: T | undefined): T {
  if (!mine) return theirs!
  if (!theirs) return mine
  if (mine.updatedAt !== theirs.updatedAt) return mine.updatedAt > theirs.updatedAt ? mine : theirs
  return stableJson(mine) >= stableJson(theirs) ? mine : theirs
}

function byId(a: Base, b: Base): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function listFile(records: Base[]): string {
  if (records.length === 0) return '[]\n'
  return `[\n${records.map((r) => `  ${stableJson(r)}`).join(',\n')}\n]\n`
}

/** Tasks are stored by the month they were made in, so a file never grows without end. */
function monthOfTask(task: Task): string {
  return /^\d{4}-\d{2}/.test(task.createdAt ?? '') ? task.createdAt.slice(0, 7) : '0000-00'
}

export function recordsToFiles(all: AllRecords): Map<string, string> {
  const files = new Map<string, string>()
  if (all.categories.length > 0) files.set(CATEGORIES_PATH, listFile([...all.categories].sort(byId)))
  if (all.prefs.length > 0) files.set(PREFS_PATH, listFile([...all.prefs].sort(byId)))
  if (all.sections.length > 0) files.set(SECTIONS_PATH, listFile([...all.sections].sort(byId)))
  const months = new Map<string, Task[]>()
  for (const task of all.tasks) {
    const month = monthOfTask(task)
    const list = months.get(month)
    if (list) list.push(task)
    else months.set(month, [task])
  }
  for (const [month, records] of months) files.set(`aufgaben/aufgaben/${month}.json`, listFile(records.sort(byId)))
  return files
}

function isRecord(value: unknown): value is Base {
  const r = value as Base | null
  return !!r && typeof r === 'object' && typeof r.id === 'string' && r.id !== '' && typeof r.updatedAt === 'string'
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

function isValid(store: StoreName, r: Base): boolean {
  const x = r as unknown as Record<string, unknown>
  if (store === 'categories') return r.deleted === true || typeof x.name === 'string'
  if (store === 'prefs') return true
  if (store === 'sections') return r.deleted === true || (typeof x.name === 'string' && typeof x.categoryId === 'string')
  if (typeof x.createdAt !== 'string') return false
  // A cleaned-up task keeps only what is needed to tell other devices.
  if (r.deleted) return true
  if (typeof x.title !== 'string') return false
  if (x.due !== undefined && !(typeof x.due === 'string' && DAY.test(x.due))) return false
  if (x.time !== undefined && !(typeof x.time === 'string' && /^\d{2}:\d{2}$/.test(x.time))) return false
  if (x.repeat !== undefined) {
    const repeat = x.repeat as Record<string, unknown> | null
    if (!repeat || !Number.isInteger(repeat.every) || (repeat.every as number) < 1) return false
    if (!['day', 'week', 'month', 'year'].includes(repeat.unit as string)) return false
  }
  return true
}

export function filesToRecords(files: Map<string, string>): AllRecords & { unreadable: string[] } {
  const result: AllRecords & { unreadable: string[] } = { categories: [], tasks: [], prefs: [], sections: [], unreadable: [] }
  for (const [path, text] of files) {
    const store = storeOf(path)
    if (!store) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      result.unreadable.push(path)
      continue
    }
    if (!Array.isArray(parsed)) {
      result.unreadable.push(path)
      continue
    }
    for (const item of parsed) {
      if (!isRecord(item) || !isValid(store, item)) continue
      ;(result[store] as Base[]).push(item)
    }
  }
  return result
}
