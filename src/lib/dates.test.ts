import { expect, test } from 'vitest'
import { formatRepeat, nextOccurrence } from './dates'

test('next occurrence keeps the rhythm and lies ahead', () => {
  expect(nextOccurrence({ every: 1, unit: 'day' }, '2026-12-02', '2026-12-02')).toBe('2026-12-03')
  expect(nextOccurrence({ every: 2, unit: 'week' }, '2026-12-02', '2026-12-02')).toBe('2026-12-16')
  // Done late: still on the same cadence, after today.
  expect(nextOccurrence({ every: 2, unit: 'week' }, '2026-11-04', '2026-12-02')).toBe('2026-12-16')
  expect(nextOccurrence({ every: 1, unit: 'month' }, '2026-01-31', '2026-01-31')).toBe('2026-02-28')
  expect(nextOccurrence({ every: 1, unit: 'month' }, '2026-02-28', '2026-02-28')).toBe('2026-03-28')
  expect(nextOccurrence({ every: 1, unit: 'week', weekdays: [1, 4] }, '2026-12-03', '2026-12-03')).toBe('2026-12-07')
  expect(nextOccurrence({ every: 1, unit: 'week', weekdays: [1, 4] }, '2026-12-07', '2026-12-07')).toBe('2026-12-10')
  expect(nextOccurrence({ every: 2, unit: 'week', weekdays: [1, 4] }, '2026-12-03', '2026-12-03')).toBe('2026-12-14')
  expect(nextOccurrence({ every: 1, unit: 'day', workdays: true }, '2026-12-04', '2026-12-04')).toBe('2026-12-07')
  expect(nextOccurrence({ every: 1, unit: 'year' }, '2026-05-14', '2026-05-14')).toBe('2027-05-14')
})

test('repeat labels', () => {
  expect(formatRepeat({ every: 2, unit: 'week' })).toBe('Alle zwei Wochen')
  expect(formatRepeat({ every: 1, unit: 'week', weekdays: [4, 1] })).toBe('Jeden Montag und Donnerstag')
  expect(formatRepeat({ every: 1, unit: 'day' })).toBe('Jeden Tag')
  expect(formatRepeat({ every: 1, unit: 'day', workdays: true })).toBe('Jeden Werktag')
})
