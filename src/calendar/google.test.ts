import { expect, test } from 'vitest'
import type { Task } from '../model/types'
import { eventFor, eventId, mirror } from './google'
import { icsFor, rrule } from './links'

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, createdAt: '2026-12-02T10:00:00.000Z', order: 1, updatedAt: 'x', ...extra })

/** A tiny stand-in for one Google calendar. */
function fakeCalendar() {
  const events = new Map<string, Record<string, unknown>>()
  const calls: string[] = []
  const fetch = (async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET'
    const path = new URL(url).pathname.replace('/calendar/v3/calendars/cal/events', '')
    calls.push(`${method} ${path || '/'}`)
    const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
    if (method === 'GET') return json(200, { items: [...events.values()] })
    const id = path.slice(1)
    if (method === 'PUT') {
      if (!events.has(id)) return json(404)
      events.set(id, JSON.parse(init.body as string))
      return json(200)
    }
    if (method === 'POST') {
      const body = JSON.parse(init.body as string)
      events.set(body.id, body)
      return json(200)
    }
    if (method === 'DELETE') return events.delete(id) ? new Response(null, { status: 204 }) : json(410)
    return json(400)
  }) as unknown as typeof globalThis.fetch
  return { events, calls, fetch }
}

test('event ids only use characters Google allows', () => {
  expect(eventId('3f1c-uuid@2026-12-16~0')).toMatch(/^[a-v0-9]{5,1024}$/)
})

test('timed tasks ring at their time, whole-day tasks use the calendar default', () => {
  const timed = eventFor(task('a', { due: '2026-12-03', time: '23:45' }), [], new Map(), 'Europe/Berlin')!
  expect(timed.start).toEqual({ dateTime: '2026-12-03T23:45:00', timeZone: 'Europe/Berlin' })
  expect(timed.end).toEqual({ dateTime: '2026-12-04T00:15:00', timeZone: 'Europe/Berlin' })
  expect(timed.reminders).toEqual({ useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] })
  const allDay = eventFor(task('b', { due: '2026-12-31' }), [], new Map(), 'Europe/Berlin')!
  expect(allDay.end).toEqual({ date: '2027-01-01' })
  expect(eventFor(task('c'), [], new Map(), 'x')).toBeNull()
  expect(eventFor(task('d', { due: '2026-12-03', status: 'done' }), [], new Map(), 'x')).toBeNull()
})

test('mirror adds, updates only what changed, and removes checked tasks but not hand-made events', async () => {
  const cal = fakeCalendar()
  cal.events.set('handmade', { id: 'handmade', summary: 'Geburtstag' })
  const tasks = [task('a', { due: '2026-12-03' }), task('b', { due: '2026-12-04', time: '09:00' }), task('c')]
  expect(await mirror('t', 'cal', tasks, [], cal.fetch)).toEqual({ written: 2, removed: 0 })
  expect(await mirror('t', 'cal', tasks, [], cal.fetch)).toEqual({ written: 0, removed: 0 })
  const next = [{ ...tasks[0], title: 'neu' }, { ...tasks[1], status: 'done' as const }, tasks[2]]
  expect(await mirror('t', 'cal', next, [], cal.fetch)).toEqual({ written: 1, removed: 1 })
  expect([...cal.events.keys()].sort()).toEqual([eventId('a'), 'handmade'].sort())
})

test('ics and repeat rules', () => {
  expect(rrule({ every: 2, unit: 'week', weekdays: [1, 4] })).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH')
  expect(rrule({ every: 1, unit: 'day', workdays: true })).toBe('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')
  const ics = icsFor(task('x', { title: 'Müll, raus', due: '2026-12-07', time: '19:00', repeat: { every: 1, unit: 'week', weekdays: [1] } }), new Date('2026-12-02T10:00:00Z'))
  expect(ics).toContain('DTSTART:20261207T190000')
  expect(ics).toContain('SUMMARY:Müll\\, raus')
  expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO')
})
