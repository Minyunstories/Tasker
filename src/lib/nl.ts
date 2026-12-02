import type { Priority, Repeat } from '../model/types'
import { addDays, addMonths, firstOccurrence, toDay, weekdayOf } from './dates'

/**
 * Reads German date words out of a task title, the way Todoist does:
 * „Zahnarzt anrufen morgen um 15 Uhr“, „Müll raus jeden Montag“, „Bericht alle zwei Wochen p1 #arbeit“.
 */
export interface Parsed {
  /** The title without the recognised words. */
  title: string
  due?: string
  time?: string
  repeat?: Repeat
  priority?: Priority
  /** Minutes before, from „1 Std vorher“. */
  remind?: number
  /** The word after #, as typed (without #). */
  category?: string
  /** The recognised pieces of the input, for showing what was understood. */
  found: string[]
}

const L = '[\\p{L}\\d]'
const START = `(?<!${L})`
const END = `(?!${L})`

const WEEKDAYS: Record<string, number> = {
  sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6,
}
const WEEKDAY_SHORT: Record<string, number> = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 }
const WEEKDAY = `(?:sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend)`
/** Short names only count in a list after „jeden“, never on their own (so, do …). */
const WEEKDAY_ANY = `(?:${WEEKDAY}|mo|di|mi|do|fr|sa|so)`

const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, jänner: 1, februar: 2, feb: 2, märz: 3, mär: 3, maerz: 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6,
  juli: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12,
}
const MONTH = `(?:${Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|')})\\.?`

const NUMBERS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
}
const NUMBER = `(?:\\d{1,3}|${Object.keys(NUMBERS).join('|')})`

function toNumber(word: string): number {
  return /^\d+$/.test(word) ? Number(word) : NUMBERS[word] ?? 1
}

const UNITS: Record<string, Repeat['unit']> = {
  tag: 'day', tage: 'day', tagen: 'day', woche: 'week', wochen: 'week', monat: 'month', monate: 'month', monaten: 'month', jahr: 'year', jahre: 'year', jahren: 'year',
}
const UNIT = `(?:tagen|tage|tag|wochen|woche|monaten|monate|monat|jahren|jahre|jahr)`

function weekdayIndex(word: string): number {
  const w = word.toLowerCase().replace(/s$/, '')
  return WEEKDAYS[w] ?? WEEKDAY_SHORT[w] ?? WEEKDAYS[word.toLowerCase()]
}

/** The next such weekday after today (today itself does not count). */
function nextWeekday(day: number, now: string): string {
  let date = addDays(now, 1)
  while (weekdayOf(date) !== day) date = addDays(date, 1)
  return date
}

function validDay(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1) return null
  if (d > new Date(y, m, 0).getDate()) return null
  return toDay(new Date(y, m - 1, d, 12))
}

/** A date without a year lies ahead: in this year, or next year if it has passed. */
function dateAhead(m: number, d: number, now: string): string | null {
  const year = Number(now.slice(0, 4))
  const thisYear = validDay(year, m, d)
  if (thisYear && thisYear >= now) return thisYear
  return validDay(year + 1, m, d)
}

function clockTime(hour: number, minute: number): string | null {
  if (hour > 23 || minute > 59) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

interface Rule {
  pattern: string
  apply: (match: RegExpExecArray, state: State) => boolean
}

interface State {
  now: string
  due?: string
  time?: string
  repeat?: Repeat
  priority?: Priority
  category?: string
  remind?: number
  /** A day for the first time of a repeat, like „jeden 15.“. */
  repeatStart?: string
}

const RULES: Rule[] = [
  // Repeats first: they contain words the date rules would take on their own.
  {
    // jeden Werktag, werktags
    pattern: `(?:jeden\\s+werktag|werktags|an\\s+werktagen)`,
    apply: (_m, s) => !s.repeat && ((s.repeat = { every: 1, unit: 'day', workdays: true }), true),
  },
  {
    // alle zwei Wochen am Freitag, jede Woche am Montag und Donnerstag
    pattern: `(?:jeden|jede|jedes|alle)\\s+(?:(${NUMBER})\\s+)?(wochen|woche)\\s+(?:am\\s+|an\\s+|immer\\s+)?(${WEEKDAY_ANY}(?:\\s*(?:,|und|&)\\s*${WEEKDAY_ANY})*)`,
    apply: (m, s) => {
      if (s.repeat) return false
      const days = m[3].split(/\s*(?:,|und|&)\s*/).map(weekdayIndex)
      if (days.some((d) => d === undefined)) return false
      s.repeat = { every: m[1] ? toNumber(m[1]) : 1, unit: 'week', weekdays: [...new Set(days)].sort() }
      return true
    },
  },
  {
    // jeden Montag, jeden Mo und Do, montags, montags und freitags
    pattern: `(?:(?:jeden|immer)\\s+(${WEEKDAY_ANY}(?:\\s*(?:,|und|&)\\s*${WEEKDAY_ANY})*)|(${WEEKDAY}s(?:\\s*(?:,|und|&)\\s*${WEEKDAY}s)*))`,
    apply: (m, s) => {
      if (s.repeat) return false
      const days = (m[1] ?? m[2]).split(/\s*(?:,|und|&)\s*/).map(weekdayIndex)
      if (days.some((d) => d === undefined)) return false
      s.repeat = { every: 1, unit: 'week', weekdays: [...new Set(days)].sort() }
      return true
    },
  },
  {
    // jeden 15., am 1. jedes Monats, jeden Monat am 3.
    pattern: `(?:jeden\\s+(\\d{1,2})\\.(?:\\s+(?:des\\s+)?(?:monats|im\\s+monat))?|(?:am\\s+)?(\\d{1,2})\\.\\s+(?:jedes|jeden)\\s+monats?|jeden\\s+monat\\s+am\\s+(\\d{1,2})\\.)`,
    apply: (m, s) => {
      if (s.repeat) return false
      const day = Number(m[1] ?? m[2] ?? m[3])
      if (day < 1 || day > 31) return false
      s.repeat = { every: 1, unit: 'month' }
      const [y, mo] = s.now.split('-').map(Number)
      const last = new Date(y, mo, 0).getDate()
      let start = `${s.now.slice(0, 8)}${String(Math.min(day, last)).padStart(2, '0')}`
      if (start < s.now) start = addMonths(s.now.slice(0, 8) + '01', 1, day)
      s.repeatStart = start
      return true
    },
  },
  {
    // jeden Tag, jede Woche, alle 2 Wochen, alle zwei Tage, jedes Jahr
    pattern: `(?:jeden|jede|jedes|alle)\\s+(?:(${NUMBER})\\s+)?(${UNIT})`,
    apply: (m, s) => {
      if (s.repeat) return false
      s.repeat = { every: m[1] ? toNumber(m[1]) : 1, unit: UNITS[m[2]] }
      return true
    },
  },
  {
    pattern: `(täglich|wöchentlich|zweiwöchentlich|monatlich|vierteljährlich|halbjährlich|jährlich)`,
    apply: (m, s) => {
      if (s.repeat) return false
      const map: Record<string, Repeat> = {
        täglich: { every: 1, unit: 'day' },
        wöchentlich: { every: 1, unit: 'week' },
        zweiwöchentlich: { every: 2, unit: 'week' },
        monatlich: { every: 1, unit: 'month' },
        vierteljährlich: { every: 3, unit: 'month' },
        halbjährlich: { every: 6, unit: 'month' },
        jährlich: { every: 1, unit: 'year' },
      }
      s.repeat = { ...map[m[1]] }
      return true
    },
  },
  // Dates
  {
    pattern: `(?:(?:ab|am|bis)\\s+)?(heute|übermorgen|morgen)`,
    apply: (m, s) => {
      if (s.due) return false
      s.due = addDays(s.now, { heute: 0, morgen: 1, übermorgen: 2 }[m[1] as 'heute'])
      return true
    },
  },
  {
    pattern: `in\\s+(${NUMBER})\\s+(${UNIT})`,
    apply: (m, s) => {
      if (s.due) return false
      const n = toNumber(m[1])
      const unit = UNITS[m[2]]
      s.due = unit === 'day' ? addDays(s.now, n) : unit === 'week' ? addDays(s.now, 7 * n) : addMonths(s.now, unit === 'month' ? n : 12 * n)
      return true
    },
  },
  {
    pattern: `(?:nächste|kommende)\\s+woche`,
    apply: (_m, s) => !s.due && ((s.due = nextWeekday(1, s.now)), true),
  },
  {
    pattern: `(?:nächsten|kommenden)\\s+monat`,
    apply: (_m, s) => !s.due && ((s.due = addMonths(s.now.slice(0, 8) + '01', 1)), true),
  },
  {
    pattern: `(?:am\\s+|dieses\\s+|nächstes\\s+)?wochenende`,
    apply: (_m, s) => !s.due && ((s.due = weekdayOf(s.now) === 6 ? s.now : nextWeekday(6, s.now)), true),
  },
  {
    // 24.12., am 24.12.2026, 3.1.27
    pattern: `(?:(?:ab|am|bis)\\s+)?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?`,
    apply: (m, s) => {
      if (s.due) return false
      const d = Number(m[1])
      const mo = Number(m[2])
      const day = m[3] ? validDay(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), mo, d) : dateAhead(mo, d, s.now)
      if (!day) return false
      s.due = day
      return true
    },
  },
  {
    // 24. Dezember, am 3. jan 2027
    pattern: `(?:(?:ab|am|bis)\\s+)?(\\d{1,2})\\.?\\s+(${MONTH})(?:\\s+(\\d{4}))?`,
    apply: (m, s) => {
      if (s.due) return false
      const d = Number(m[1])
      const mo = MONTHS[m[2].replace(/\.$/, '')]
      const day = m[3] ? validDay(Number(m[3]), mo, d) : dateAhead(mo, d, s.now)
      if (!day) return false
      s.due = day
      return true
    },
  },
  {
    // ISO 2026-12-24, as a date picker would write it
    pattern: `(\\d{4})-(\\d{2})-(\\d{2})`,
    apply: (m, s) => {
      if (s.due) return false
      const day = validDay(Number(m[1]), Number(m[2]), Number(m[3]))
      if (!day) return false
      s.due = day
      return true
    },
  },
  {
    // am Montag, nächsten Freitag, diesen Samstag, Montag
    pattern: `(?:(?:ab|am|bis|nächsten|kommenden|diesen)\\s+)?(${WEEKDAY})`,
    apply: (m, s) => {
      if (s.due) return false
      s.due = nextWeekday(weekdayIndex(m[1]), s.now)
      return true
    },
  },
  // Reminder before: „1 Std vorher“, „erinnere 30 Minuten vorher“, „einen Tag vorher“
  {
    pattern: `(?:erinner(?:e|ung)(?:\\s+mich)?\\s+)?(${NUMBER}|halbe)\\s+(min|minuten|minute|std|stunden|stunde|h|tage|tag)\\.?\\s+(?:vorher|davor)`,
    apply: (m, s) => {
      if (s.remind !== undefined) return false
      const unit = m[2]
      const n = m[1] === 'halbe' ? 0.5 : toNumber(m[1])
      s.remind = Math.round(n * (unit.startsWith('min') ? 1 : unit.startsWith('tag') ? 1440 : 60))
      return true
    },
  },
  // Times
  {
    // um 15 Uhr, um 15:30, 9 Uhr, 15.30 Uhr, um 9
    pattern: `(?:um\\s+(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*uhr)?|(\\d{1,2})(?:[:.](\\d{2}))?\\s*uhr|(\\d{1,2}):(\\d{2}))`,
    apply: (m, s) => {
      if (s.time) return false
      const hour = Number(m[1] ?? m[3] ?? m[5])
      const minute = Number(m[2] ?? m[4] ?? m[6] ?? 0)
      const time = clockTime(hour, minute)
      if (!time) return false
      s.time = time
      return true
    },
  },
  {
    pattern: `(morgens|früh|vormittags|mittags|nachmittags|abends)`,
    apply: (m, s) => {
      if (s.time) return false
      s.time = { morgens: '08:00', früh: '08:00', vormittags: '10:00', mittags: '12:00', nachmittags: '15:00', abends: '19:00' }[m[1] as 'morgens']
      return true
    },
  },
  // Priority and category
  {
    pattern: `(?:p|!)([123])`,
    apply: (m, s) => !s.priority && ((s.priority = Number(m[1]) as Priority), true),
  },
]

export function parseTask(input: string, now: string): Parsed {
  const state: State = { now }
  const found: string[] = []
  // Taken characters become NUL in the working copy, so no rule reads them twice.
  let work = input.toLowerCase()
  const taken: [number, number][] = []

  for (const rule of RULES) {
    const regex = new RegExp(`${START}${rule.pattern}${END}`, 'giu')
    let match: RegExpExecArray | null
    while ((match = regex.exec(work))) {
      if (rule.apply(match, state)) {
        const from = match.index
        const to = from + match[0].length
        taken.push([from, to])
        found.push(input.slice(from, to))
        work = work.slice(0, from) + '\0'.repeat(to - from) + work.slice(to)
      }
    }
  }

  // #Kategorie
  const tag = /(^|\s)#([\p{L}\d_-]+)/u.exec(input)
  if (tag) {
    state.category = tag[2]
    const from = tag.index + tag[1].length
    taken.push([from, from + tag[2].length + 1])
    found.push(`#${tag[2]}`)
  }

  let title = ''
  for (let i = 0; i < input.length; i++) if (!taken.some(([a, b]) => i >= a && i < b)) title += input[i]
  title = title
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .replace(/^[,;:\s-]+|[,;:\s-]+$/g, '')
    .replace(/\s+(am|um|ab|bis|an|und)$/i, '')
    .trim()

  let due = state.due
  if (state.repeat) {
    due = firstOccurrence(state.repeat, due ?? state.repeatStart ?? now)
  }
  // A time without a day means today, or tomorrow when it has passed.
  if (state.time && !due) {
    const clock = new Date()
    const nowTime = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`
    due = now === toDay(clock) && state.time <= nowTime ? addDays(now, 1) : now
  }

  return { title: title || input.trim(), due, time: state.time, repeat: state.repeat, priority: state.priority, category: state.category, remind: state.remind, found }
}
