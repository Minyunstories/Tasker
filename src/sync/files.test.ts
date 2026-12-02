import { expect, test } from 'vitest'
import type { Task } from '../model/types'
import { filesToRecords, recordsToFiles } from './files'

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, createdAt: '2026-12-02T10:00:00.000Z', order: 1, updatedAt: '2026-12-02T10:00:00.000Z', ...extra })

test('tasks are stored by the month they were made in and read back the same', () => {
  const all = { categories: [], prefs: [], sections: [], tasks: [task('b'), task('a', { createdAt: '2027-01-05T08:00:00.000Z', due: '2027-01-09', repeat: { every: 2, unit: 'week' } })] }
  const files = recordsToFiles(all)
  expect([...files.keys()].sort()).toEqual(['aufgaben/aufgaben/2026-12.json', 'aufgaben/aufgaben/2027-01.json'])
  const back = filesToRecords(files)
  expect(back.tasks.map((t) => t.id).sort()).toEqual(['a', 'b'])
  expect(recordsToFiles({ ...back, categories: [], prefs: [], sections: [] })).toEqual(files)
})

test('broken records are skipped, tombstones are kept', () => {
  const text = JSON.stringify([
    task('ok'),
    { id: 'gone', createdAt: '2026-12-02T10:00:00.000Z', updatedAt: 'x', deleted: true },
    { ...task('bad'), due: 'morgen' },
    { ...task('bad2'), repeat: { every: 0, unit: 'week' } },
  ])
  const read = filesToRecords(new Map([['aufgaben/aufgaben/2026-12.json', text], ['aufgaben/kategorien.json', '{']]))
  expect(read.tasks.map((t) => t.id)).toEqual(['ok', 'gone'])
  expect(read.unreadable).toEqual(['aufgaben/kategorien.json'])
})
