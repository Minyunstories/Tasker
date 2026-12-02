import { beforeEach, expect, test } from 'vitest'
import { today } from '../lib/dates'
import { clearAll, listAll, listLive } from './db'
import { cleanUp, columnOf, createTask, ensureStarterCategories, moveCard, purgeArchive, saveColumns, setStatus } from './records'

beforeEach(async () => {
  await clearAll()
})

test('the first start brings Privat, Gamedev and Arbeit, once', async () => {
  await ensureStarterCategories()
  await ensureStarterCategories()
  expect((await listLive('categories')).map((c) => c.name).sort()).toEqual(['Arbeit', 'Gamedev', 'Privat'])
})

test('checking a repeating task makes the next one, also when checked twice', async () => {
  const now = today()
  const task = await createTask({ title: 'Müll', due: now, repeat: { every: 1, unit: 'week' } })
  const sub = await createTask({ title: 'Tonne raus', parentId: task.id })
  await setStatus(task, 'done', await listLive('tasks'))
  await setStatus({ ...task, status: undefined }, 'done', await listLive('tasks'))
  const all = await listLive('tasks')
  const open = all.filter((t) => t.status !== 'done' && !t.parentId)
  expect(open).toHaveLength(1)
  expect(open[0].due! > now).toBe(true)
  expect(open[0].series).toBe(task.id)
  // The subtask comes along, unchecked.
  const copied = all.filter((t) => t.parentId === open[0].id)
  expect(copied.map((t) => t.title)).toEqual([sub.title])
  expect(copied[0].status).toBeUndefined()
})

test('Aufräumen archives only checked tasks, with their subtasks; old archive is purged', async () => {
  const a = await createTask({ title: 'A', notes: 'lang' })
  await createTask({ title: 'A1', parentId: a.id })
  const b = await createTask({ title: 'B' })
  await setStatus(a, 'done', await listLive('tasks'))
  const all = await listLive('tasks')
  expect(await cleanUp(all, all)).toBe(1)
  const after = await listLive('tasks')
  expect(after.filter((t) => !t.archived).map((t) => t.title)).toEqual([b.title])
  const archived = after.filter((t) => t.archived)
  expect(archived.map((t) => t.title).sort()).toEqual(['A', 'A1'])
  expect(await purgeArchive(archived, 90)).toBe(0)
  expect(await purgeArchive(archived, 90, new Date(Date.now() + 100 * 86_400_000))).toBe(2)
  expect((await listAll('tasks')).filter((t) => t.deleted).every((t) => t.title === undefined)).toBe(true)
})

test('moving a card changes its column and its place', async () => {
  const parent = await createTask({ title: 'Projekt', board: true })
  const one = await createTask({ title: 'Eins', parentId: parent.id })
  const two = await createTask({ title: 'Zwei', parentId: parent.id })
  let all = await listLive('tasks')
  await moveCard(one, 'doing', null, [], all)
  all = await listLive('tasks')
  const moved = all.find((t) => t.id === one.id)!
  expect(moved.status).toBe('doing')
  await moveCard(all.find((t) => t.id === two.id)!, 'doing', one.id, [moved], all)
  all = await listLive('tasks')
  const column = all.filter((t) => t.status === 'doing').sort((x, y) => x.order - y.order)
  expect(column.map((t) => t.title)).toEqual(['Zwei', 'Eins'])
  await moveCard(column[1], 'done', null, [], all)
  expect((await listLive('tasks')).find((t) => t.id === one.id)!.doneAt).toBeTruthy()
})

test('a board with its own column: cards move there and come back when it is removed', async () => {
  const board = await createTask({ title: 'Release', board: true })
  const card = await createTask({ title: 'Trailer', parentId: board.id })
  await saveColumns(board, [{ id: 'open', name: 'Offen' }, { id: 'review', name: 'Review' }, { id: 'done', name: 'Fertig' }])
  let all = await listLive('tasks')
  let b = all.find((t) => t.id === board.id)!
  await moveCard(all.find((t) => t.id === card.id)!, 'review', null, [], all)
  all = await listLive('tasks')
  const moved = all.find((t) => t.id === card.id)!
  expect(columnOf(moved, b)).toBe('review')
  expect(moved.status).toBe('doing')
  await saveColumns(b, [{ id: 'open', name: 'Offen' }, { id: 'done', name: 'Fertig' }])
  b = (await listLive('tasks')).find((t) => t.id === board.id)!
  expect(columnOf(moved, b)).toBe('open')
})
