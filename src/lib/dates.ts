import type { Repeat } from '../model/types'

/** Days are YYYY-MM-DD in local time, without a time zone. */
const pad = (n: number) => String(n).padStart(2, '0')

export function toDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function today(): string {
  return toDay(new Date())
}

export function addDays(day: string, days: number): string {
  const date = fromDay(day)
  date.setDate(date.getDate() + days)
  return toDay(date)
}

/** Keeps the day of the month where it can; the 31st becomes the last day of a shorter month. */
export function addMonths(day: string, months: number, wantedDay?: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const index = y * 12 + (m - 1) + months
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  const last = new Date(year, month, 0).getDate()
  return `${year}-${pad(month)}-${pad(Math.min(wantedDay ?? d, last))}`
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(day: string): number {
  return fromDay(day).getDay()
}

/** Monday of the week the day is in. */
export function startOfWeek(day: string): string {
  return addDays(day, -((weekdayOf(day) + 6) % 7))
}

export function endOfWeek(day: string): string {
  return addDays(startOfWeek(day), 6)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((fromDay(to).getTime() - fromDay(from).getTime()) / 86_400_000)
}

const WEEKDAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
export const WEEKDAY_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const MONTH_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.']

/** „Heute“, „Morgen“, „Gestern“, „Freitag“ (within the next week) or „Mo, 7. Dez.“. */
export function formatDay(day: string, now = today()): string {
  const diff = daysBetween(now, day)
  if (diff === 0) return 'Heute'
  if (diff === 1) return 'Morgen'
  if (diff === -1) return 'Gestern'
  if (diff > 1 && diff < 7) return WEEKDAY_LONG[weekdayOf(day)]
  const [y, m, d] = day.split('-').map(Number)
  const year = y !== Number(now.slice(0, 4)) ? ` ${y}` : ''
  return `${WEEKDAY_SHORT[weekdayOf(day)]}, ${d}. ${MONTH_SHORT[m - 1]}${year}`
}

/** A heading for a day in a list: „Mittwoch, 2. Dezember“. */
export function formatDayLong(day: string): string {
  return fromDay(day).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
}

const UNIT_ONE = { day: 'Tag', week: 'Woche', month: 'Monat', year: 'Jahr' } as const
const UNIT_MANY = { day: 'Tage', week: 'Wochen', month: 'Monate', year: 'Jahre' } as const
const EVERY_ONE = { day: 'Jeden Tag', week: 'Jede Woche', month: 'Jeden Monat', year: 'Jedes Jahr' } as const
const NUMBER_WORDS = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']

export function formatRepeat(repeat: Repeat): string {
  if (repeat.workdays) return 'Jeden Werktag'
  const count = repeat.every === 1 ? '' : `${NUMBER_WORDS[repeat.every] ?? repeat.every} `
  if (repeat.unit === 'week' && repeat.weekdays?.length) {
    const days = [...repeat.weekdays]
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => WEEKDAY_LONG[d])
    const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} und ${days.at(-1)}` : days[0]
    return repeat.every === 1 ? `Jeden ${list}` : `Alle ${count}Wochen am ${list}`
  }
  if (repeat.every === 1) return EVERY_ONE[repeat.unit]
  return `Alle ${count}${repeat.every === 1 ? UNIT_ONE[repeat.unit] : UNIT_MANY[repeat.unit]}`
}

function stepOnce(repeat: Repeat, day: string, anchorDay: number): string {
  if (repeat.workdays) {
    let next = addDays(day, 1)
    while (weekdayOf(next) === 0 || weekdayOf(next) === 6) next = addDays(next, 1)
    return next
  }
  switch (repeat.unit) {
    case 'day':
      return addDays(day, repeat.every)
    case 'week': {
      const days = repeat.weekdays?.length ? repeat.weekdays : null
      if (!days) return addDays(day, 7 * repeat.every)
      // The next chosen day in this week; after Sunday, skip the weeks in between.
      const weekEnd = endOfWeek(day)
      for (let next = addDays(day, 1); next <= weekEnd; next = addDays(next, 1)) if (days.includes(weekdayOf(next))) return next
      return firstOccurrence(repeat, addDays(startOfWeek(day), 7 * repeat.every))
    }
    case 'month':
      return addMonths(day, repeat.every, anchorDay)
    case 'year':
      return addMonths(day, 12 * repeat.every, anchorDay)
  }
}

/**
 * The next date of a repeating task after `due`. The rhythm stays: a task done late
 * moves on in its own steps until it lies after today.
 */
export function nextOccurrence(repeat: Repeat, due: string, now = today()): string {
  const anchorDay = Number(due.slice(8, 10))
  let next = stepOnce(repeat, due, anchorDay)
  for (let guard = 0; next <= now && guard < 5000; guard++) next = stepOnce(repeat, next, anchorDay)
  return next
}

/** The first date that fits a repeat, from `from` on (the day itself counts). */
export function firstOccurrence(repeat: Repeat, from: string): string {
  if (repeat.workdays) {
    let day = from
    while (weekdayOf(day) === 0 || weekdayOf(day) === 6) day = addDays(day, 1)
    return day
  }
  if (repeat.unit === 'week' && repeat.weekdays?.length) {
    let day = from
    while (!repeat.weekdays.includes(weekdayOf(day))) day = addDays(day, 1)
    return day
  }
  return from
}
