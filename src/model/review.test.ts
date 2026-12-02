import { expect, test } from 'vitest'
import type { Task } from './types'
import { review } from './review'

const at = (day: string) => new Date(`${day}T12:00:00`).toISOString()
const t = (id: string, day: string, categoryId?: string): Task => ({ id, title: id, createdAt: '', order: 1, updatedAt: '', status: 'done', doneAt: at(day), categoryId })

test('counts per day, week, streak and list', () => {
  const tasks = [t('a', '2026-12-02', 'g'), t('b', '2026-12-01', 'g'), t('c', '2026-11-30'), t('d', '2026-11-26'), { ...t('e', '2026-12-02'), status: undefined }]
  const r = review(tasks, '2026-12-02')
  expect(r.days.map((d) => d.count)).toEqual([1, 1, 1, 0, 0, 0, 0])
  expect(r.thisWeek).toBe(3)
  expect(r.lastWeek).toBe(1)
  expect(r.streak).toBe(3)
  expect(r.byCategory).toEqual([{ categoryId: 'g', count: 2 }, { categoryId: '', count: 1 }])
  expect(r.recent.map((x) => x.id)).toEqual(['a', 'b', 'c'])
})
