import { nextOccurrence, today } from '../lib/dates'
import { CATEGORY_COLORS, DEFAULT_COLUMNS, type BoardColumn, type Category, type Section, type Status, type Task } from '../model/types'
import { getRecord, listAll, putMany, putRecords } from './db'

export function newId(): string {
  return crypto.randomUUID()
}

/** Fixed ids, so two devices that start at the same time do not get the categories twice. */
const STARTER: Pick<Category, 'id' | 'name' | 'color' | 'order'>[] = [
  { id: 'privat', name: 'Privat', color: CATEGORY_COLORS[0], order: 1 },
  { id: 'gamedev', name: 'Gamedev', color: CATEGORY_COLORS[2], order: 2 },
  { id: 'arbeit', name: 'Arbeit', color: CATEGORY_COLORS[1], order: 3 },
]

/** The very first start (no category ever, not even a deleted one) gets Privat, Gamedev and Arbeit. */
export async function ensureStarterCategories(): Promise<void> {
  if ((await listAll('categories')).length > 0) return
  await putRecords('categories', STARTER.map((c) => ({ ...c, updatedAt: '' })), { silent: true })
}

export type TaskDraft = Omit<Task, 'id' | 'updatedAt' | 'createdAt' | 'order'> & { order?: number }

let lastOrder = 0
/** Later tasks sort after earlier ones. */
function nextOrder(): number {
  lastOrder = Math.max(Date.now(), lastOrder + 1)
  return lastOrder
}

export async function createTask(draft: TaskDraft): Promise<Task> {
  const task: Task = { ...clean(draft), id: newId(), createdAt: new Date().toISOString(), order: draft.order ?? nextOrder(), updatedAt: '' }
  await putRecords('tasks', [task])
  return (await getRecord('tasks', task.id))!
}

/** Leaves out empty values, so a record carries only what it has. */
function clean<T extends object>(record: T): T {
  const result = { ...record } as Record<string, unknown>
  for (const [key, value] of Object.entries(result)) if (value === undefined || value === '' || value === null) delete result[key]
  return result as T
}

export async function updateTask(task: Task, patch: Partial<Task>): Promise<void> {
  const next = { ...task, ...patch }
  // Removing a value: undefined in the patch.
  for (const [key, value] of Object.entries(patch)) if (value === undefined || value === '') delete (next as Record<string, unknown>)[key]
  if (!next.due) delete next.time
  await putRecords('tasks', [next])
}

/**
 * Checks or unchecks a task (or moves a card). A repeating task that is checked gets its next
 * date as a new task; the checked one stays grey until „Aufräumen“.
 */
export async function setStatus(task: Task, status: Status, all: Task[]): Promise<void> {
  const changes: Task[] = []
  const updated: Task = { ...task }
  if (status === 'open') delete updated.status
  else updated.status = status
  if (status === 'done') updated.doneAt = task.doneAt ?? new Date().toISOString()
  else delete updated.doneAt
  // Unchecked again from the look back: back into the lists.
  if (status !== 'done') delete updated.archived
  changes.push(updated)

  if (status === 'done' && task.status !== 'done' && task.repeat && task.due) {
    const due = nextOccurrence(task.repeat, task.due, today())
    const series = task.series ?? task.id
    // The same id on every device: checking it twice (or on two phones) makes one next task.
    const id = `${series}@${due}`
    if (!(await getRecord('tasks', id))) {
      const now = new Date().toISOString()
      const next: Task = { ...updated, id, series, due, createdAt: now, updatedAt: '' }
      delete next.status
      delete next.doneAt
      changes.push(next)
      const subtasks = all.filter((t) => t.parentId === task.id && !t.deleted)
      subtasks.forEach((sub, index) => {
        const copy: Task = { ...sub, id: `${id}~${index}`, parentId: id, createdAt: now, updatedAt: '' }
        delete copy.status
        delete copy.doneAt
        changes.push(copy)
      })
    }
  }
  await putMany({ tasks: changes })
}

/** A tombstone with only what other devices need to know. */
function tombstone(task: Task): Task {
  return { id: task.id, createdAt: task.createdAt, deleted: true, updatedAt: task.updatedAt } as Task
}

function withSubtasks(ids: Set<string>, all: Task[]): Task[] {
  return all.filter((t) => !t.deleted && (ids.has(t.id) || (t.parentId !== undefined && ids.has(t.parentId))))
}

/**
 * „Aufräumen“: takes the checked tasks among these (with their subtasks) out of every view.
 * They stay in the archive for the look back.
 */
export async function cleanUp(tasks: Task[], all: Task[]): Promise<number> {
  const ids = new Set(tasks.filter((t) => t.status === 'done' && !t.deleted && !t.archived).map((t) => t.id))
  if (ids.size === 0) return 0
  await putMany({ tasks: withSubtasks(ids, all).map((t) => ({ ...t, archived: true as const })) })
  return ids.size
}

/** Archived tasks older than this many days are deleted for good. */
export async function purgeArchive(archived: Task[], days: number, now = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - days * 86_400_000).toISOString()
  const old = archived.filter((t) => (t.doneAt ?? t.createdAt) < limit)
  if (old.length > 0) await putMany({ tasks: old.map(tombstone) })
  return old.length
}

export async function deleteTask(task: Task, all: Task[]): Promise<void> {
  await putMany({ tasks: withSubtasks(new Set([task.id]), all).map(tombstone) })
}

export function boardColumns(board: Task): BoardColumn[] {
  return board.columns?.length ? board.columns : DEFAULT_COLUMNS
}

/** The column a card stands in. A card whose own column is gone goes back to „Offen“. */
export function columnOf(card: Task, board: Task): string {
  const ids = boardColumns(board).map((c) => c.id)
  const id = card.column && ids.includes(card.column) ? card.column : card.status ?? 'open'
  return ids.includes(id) ? id : 'open'
}

/** Puts a card into a column, before `beforeId` (or at the end). */
export async function moveCard(task: Task, columnId: string, beforeId: string | null, column: Task[], all: Task[]): Promise<void> {
  const others = column.filter((t) => t.id !== task.id)
  const index = beforeId ? others.findIndex((t) => t.id === beforeId) : others.length
  const at = index < 0 ? others.length : index
  const before = others[at - 1]?.order
  const after = others[at]?.order
  const order =
    before === undefined && after === undefined ? task.order : before === undefined ? after! - 1 : after === undefined ? before + 1 : (before + after) / 2
  const builtIn = columnId === 'open' || columnId === 'doing' || columnId === 'done'
  const status: Status = builtIn ? (columnId as Status) : 'doing'
  const moved: Task = { ...task, order }
  if (builtIn) delete moved.column
  else moved.column = columnId
  if (status !== (task.status ?? 'open')) await setStatus(moved, status, all)
  else await putRecords('tasks', [moved])
}

export async function saveColumns(board: Task, columns: BoardColumn[]): Promise<void> {
  const same = columns.length === DEFAULT_COLUMNS.length && columns.every((c, i) => c.id === DEFAULT_COLUMNS[i].id && c.name === DEFAULT_COLUMNS[i].name)
  await updateTask(board, { columns: same ? undefined : columns })
}

export async function saveSection(section: Partial<Section> & { name: string; categoryId: string }, count: number): Promise<void> {
  await putRecords('sections', [{ id: section.id ?? newId(), name: section.name.trim(), categoryId: section.categoryId, order: section.order ?? count + 1, updatedAt: section.updatedAt ?? '' }])
}

/** The heading goes; its tasks stay in the list, without heading. */
export async function deleteSection(section: Section, all: Task[]): Promise<void> {
  const moved = all
    .filter((t) => !t.deleted && t.sectionId === section.id)
    .map((t) => {
      const next = { ...t }
      delete next.sectionId
      return next
    })
  await putMany({ sections: [{ ...section, deleted: true }], tasks: moved })
}

export async function reorderSections(sections: Section[]): Promise<void> {
  await putRecords('sections', sections.map((s, index) => ({ ...s, order: index + 1 })))
}

export async function saveCategory(category: Partial<Category> & { name: string }, count: number): Promise<void> {
  const record: Category = {
    id: category.id ?? newId(),
    name: category.name.trim(),
    color: category.color ?? CATEGORY_COLORS[count % CATEGORY_COLORS.length],
    order: category.order ?? count + 1,
    updatedAt: category.updatedAt ?? '',
  }
  await putRecords('categories', [record])
}

/** The category goes; its tasks move to the inbox. */
export async function deleteCategory(category: Category, all: Task[], sections: Section[] = []): Promise<void> {
  const moved = all
    .filter((t) => !t.deleted && t.categoryId === category.id)
    .map((t) => {
      const next = { ...t }
      delete next.categoryId
      delete next.sectionId
      return next
    })
  const gone = sections.filter((s) => s.categoryId === category.id).map((s) => ({ ...s, deleted: true as const }))
  await putMany({ categories: [{ ...category, deleted: true }], tasks: moved, sections: gone })
}

export async function reorderCategories(categories: Category[]): Promise<void> {
  await putRecords('categories', categories.map((c, index) => ({ ...c, order: index + 1 })))
}
