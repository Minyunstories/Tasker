import { expect, test } from 'vitest'
import type { Category, Task } from './types'
import { parseQuery, search } from './search'

const NOW = '2026-12-02'
const cats: Category[] = [{ id: 'g', name: 'Gamedev', color: '', order: 1, updatedAt: '' }]
const t = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, createdAt: '', order: 1, updatedAt: '', ...extra })
const tasks = [
  t('Trailer schneiden', { categoryId: 'g', priority: 1, due: '2026-12-04' }),
  t('Steuer', { due: '2026-11-30' }),
  t('Bug fixen', { categoryId: 'g', status: 'done', due: NOW }),
  t('Karte', { parentId: 'Trailer schneiden', notes: 'mit Musik' }),
]
const titles = (q: string) => search(tasks, cats, parseQuery(q), NOW).map((x) => x.title)

test('words, priority, list and time', () => {
  expect(titles('trailer')).toEqual(['Trailer schneiden'])
  expect(titles('musik')).toEqual(['Karte'])
  expect(titles('p1 #game diese woche')).toEqual(['Trailer schneiden'])
  expect(titles('#gamedev')).toEqual(['Trailer schneiden', 'Karte', 'Bug fixen'])
  expect(titles('überfällig')).toEqual(['Steuer'])
  expect(titles('erledigt')).toEqual(['Bug fixen'])
  expect(titles('ohne datum')).toEqual(['Karte'])
})
