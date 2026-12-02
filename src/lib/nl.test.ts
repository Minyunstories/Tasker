import { expect, test } from 'vitest'
import { parseTask } from './nl'

// Wednesday
const NOW = '2026-12-02'
const p = (text: string) => parseTask(text, NOW)

test('simple days', () => {
  expect(p('Zahnarzt anrufen morgen')).toMatchObject({ title: 'Zahnarzt anrufen', due: '2026-12-03' })
  expect(p('heute Müll raus')).toMatchObject({ title: 'Müll raus', due: '2026-12-02' })
  expect(p('Übermorgen Paket abholen')).toMatchObject({ title: 'Paket abholen', due: '2026-12-04' })
  expect(p('Steuer in 2 Wochen')).toMatchObject({ title: 'Steuer', due: '2026-12-16' })
  expect(p('Steuer in drei Tagen')).toMatchObject({ due: '2026-12-05' })
  expect(p('Bericht nächste Woche')).toMatchObject({ title: 'Bericht', due: '2026-12-07' })
})

test('weekdays lie ahead', () => {
  expect(p('Training am Freitag')).toMatchObject({ title: 'Training', due: '2026-12-04' })
  expect(p('Training Mittwoch')).toMatchObject({ due: '2026-12-09' })
  expect(p('Treffen nächsten Montag')).toMatchObject({ title: 'Treffen', due: '2026-12-07' })
})

test('dates with and without year', () => {
  expect(p('Geschenke bis 24.12.')).toMatchObject({ title: 'Geschenke', due: '2026-12-24' })
  expect(p('Kündigen am 1.3.')).toMatchObject({ due: '2027-03-01' })
  expect(p('Termin 5.1.2027')).toMatchObject({ due: '2027-01-05' })
  expect(p('Party 31. Dezember')).toMatchObject({ title: 'Party', due: '2026-12-31' })
  expect(p('Arzt am 3. Jan')).toMatchObject({ due: '2027-01-03' })
  expect(p('Termin 31.2.').due).toBeUndefined()
})

test('times', () => {
  expect(p('Anruf morgen um 15 Uhr')).toMatchObject({ title: 'Anruf', due: '2026-12-03', time: '15:00' })
  expect(p('Meeting Freitag 9:30')).toMatchObject({ title: 'Meeting', due: '2026-12-04', time: '09:30' })
  expect(p('Joggen morgen früh')).toMatchObject({ title: 'Joggen', due: '2026-12-03', time: '08:00' })
  expect(p('Anruf um 15:45').time).toBe('15:45')
})

test('repeats', () => {
  expect(p('Gießen alle zwei Wochen')).toMatchObject({ title: 'Gießen', repeat: { every: 2, unit: 'week' }, due: NOW })
  expect(p('Müll raus jeden Montag')).toMatchObject({ title: 'Müll raus', repeat: { every: 1, unit: 'week', weekdays: [1] }, due: '2026-12-07' })
  expect(p('Sport jeden Mo und Do um 18 Uhr')).toMatchObject({ title: 'Sport', repeat: { weekdays: [1, 4] }, due: '2026-12-03', time: '18:00' })
  expect(p('Putzen alle 2 Wochen am Samstag')).toMatchObject({ title: 'Putzen', repeat: { every: 2, unit: 'week', weekdays: [6] }, due: '2026-12-05' })
  expect(p('Vitamine täglich')).toMatchObject({ title: 'Vitamine', repeat: { every: 1, unit: 'day' } })
  expect(p('Miete jeden 1.')).toMatchObject({ title: 'Miete', repeat: { unit: 'month' }, due: '2027-01-01' })
  expect(p('Standup werktags um 9')).toMatchObject({ title: 'Standup', repeat: { workdays: true }, time: '09:00', due: NOW })
  expect(p('Blumen montags')).toMatchObject({ title: 'Blumen', repeat: { weekdays: [1] } })
  expect(p('Backup jeden Monat')).toMatchObject({ repeat: { every: 1, unit: 'month' } })
  expect(p('Geburtstag Oma jedes Jahr ab 14.5.')).toMatchObject({ title: 'Geburtstag Oma', repeat: { unit: 'year' }, due: '2027-05-14' })
})

test('priority and category', () => {
  expect(p('Bug fixen p1 #gamedev morgen')).toMatchObject({ title: 'Bug fixen', priority: 1, category: 'gamedev', due: '2026-12-03' })
})

test('words inside other words stay', () => {
  expect(p('Morgenroutine überlegen')).toMatchObject({ title: 'Morgenroutine überlegen', due: undefined })
  expect(p('Sonntagsbraten planen').due).toBeUndefined()
  expect(p('Do it').due).toBeUndefined()
})

test('reminders before', () => {
  expect(p('Meeting morgen 10 Uhr 30 Minuten vorher')).toMatchObject({ title: 'Meeting', time: '10:00', remind: 30 })
  expect(p('Zug Freitag um 8 erinnere mich 1 Std vorher')).toMatchObject({ title: 'Zug', remind: 60 })
  expect(p('Geschenk kaufen 24.12. einen Tag vorher')).toMatchObject({ title: 'Geschenk kaufen', remind: 1440 })
})
