import { addDays } from '../lib/dates'
import type { Repeat, Task } from '../model/types'

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** An iCalendar rule for a repeat, e.g. FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH. */
export function rrule(repeat: Repeat): string {
  if (repeat.workdays) return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
  const freq = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[repeat.unit]
  let rule = `FREQ=${freq}`
  if (repeat.every > 1) rule += `;INTERVAL=${repeat.every}`
  if (repeat.unit === 'week' && repeat.weekdays?.length) rule += `;BYDAY=${repeat.weekdays.map((d) => DAY_CODES[d]).join(',')}`
  return rule
}

/** Length of a timed event in the calendar. */
export const EVENT_MINUTES = 30

function compactDay(day: string): string {
  return day.replace(/-/g, '')
}

function compactLocal(day: string, time: string, plusMinutes = 0): string {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + plusMinutes
  const extraDays = Math.floor(total / 1440)
  const minutes = total % 1440
  const d = extraDays ? addDays(day, extraDays) : day
  return `${compactDay(d)}T${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`
}

/** Opens Google Calendar with the task filled in, ready to save. */
export function googleCalendarUrl(task: Task): string {
  const params = new URLSearchParams({ action: 'TEMPLATE', text: task.title })
  if (task.due) {
    params.set(
      'dates',
      task.time
        ? `${compactLocal(task.due, task.time)}/${compactLocal(task.due, task.time, EVENT_MINUTES)}`
        : `${compactDay(task.due)}/${compactDay(addDays(task.due, 1))}`,
    )
    if (task.time) params.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone)
  }
  if (task.notes) params.set('details', task.notes)
  if (task.repeat) params.set('recur', `RRULE:${rrule(task.repeat)}`)
  return `https://calendar.google.com/calendar/render?${params}`
}

function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Long lines are folded at 75 bytes, as the format asks. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const parts: string[] = []
  let current = ''
  for (const char of line) {
    if (new TextEncoder().encode(current + char).length > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = char
    } else current += char
  }
  parts.push(current)
  return parts.join('\r\n ')
}

/** One event with a reminder at its time (or at 9:00 on the day for a task without time). */
export function icsFor(task: Task, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MyTasks//Aufgaben//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${task.id}@mytasks`, `DTSTAMP:${stamp}`]
  const due = task.due!
  if (task.time) {
    lines.push(`DTSTART:${compactLocal(due, task.time)}`, `DTEND:${compactLocal(due, task.time, EVENT_MINUTES)}`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDay(due)}`, `DTEND;VALUE=DATE:${compactDay(addDays(due, 1))}`)
  }
  lines.push(`SUMMARY:${escapeText(task.title)}`)
  if (task.notes) lines.push(`DESCRIPTION:${escapeText(task.notes)}`)
  if (task.repeat) lines.push(`RRULE:${rrule(task.repeat)}`)
  lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(task.title)}`, `TRIGGER:${task.remind !== undefined ? `-PT${task.remind}M` : task.time ? '-PT0M' : 'PT9H'}`, 'END:VALARM')
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadIcs(task: Task): void {
  const blob = new Blob([icsFor(task)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${task.title.replace(/[^\p{L}\d _-]/gu, '').trim().slice(0, 40) || 'Aufgabe'}.ics`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
