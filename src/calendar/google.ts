import { addDays } from '../lib/dates'
import type { Category, Task } from '../model/types'
import { stableJson } from '../sync/files'
import { EVENT_MINUTES } from './links'

/**
 * Mirrors tasks into a Google calendar of their own („Aufgaben“), so the calendar app on the
 * phone sends real reminders. Every open task with a date is one event; checked, cleaned-up and
 * deleted tasks leave the calendar. The event id comes from the task id, so every device writes
 * the same events.
 */

export const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'
const TOKEN_KEY = 'mt.gcal.token'

export class CalendarError extends Error {
  constructor(
    readonly kind: 'auth' | 'offline' | 'not-found' | 'other',
    message: string,
  ) {
    super(message)
  }
}

// ---- Sign-in (Google Identity Services, token in the browser only) ----

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
}

interface TokenClient {
  requestAccessToken(options?: { prompt?: string }): void
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: { initTokenClient(config: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }): TokenClient } } }
  }
}

let script: Promise<void> | null = null
function loadGis(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = 'https://accounts.google.com/gsi/client'
    tag.async = true
    tag.onload = () => resolve()
    tag.onerror = () => {
      script = null
      reject(new CalendarError('offline', 'Google ist nicht erreichbar'))
    }
    document.head.append(tag)
  })
  return script
}

/** Loads Google's sign-in script ahead, so a tap can open the sign-in window at once. */
export function preloadSignIn(): void {
  void loadGis().catch(() => {})
}

export function storedToken(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as { token: string; until: number } | null
    if (saved && saved.until > Date.now() + 60_000) return saved.token
  } catch {
    // none
  }
  return null
}

export function forgetToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

/** Opens Google's sign-in window. Must run from a tap or click. */
export async function signIn(clientId: string): Promise<string> {
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (response) => {
        if (!response.access_token) return reject(new CalendarError('auth', response.error ?? 'Anmeldung abgebrochen'))
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: response.access_token, until: Date.now() + (response.expires_in ?? 3600) * 1000 }))
        resolve(response.access_token)
      },
      error_callback: (error) => reject(new CalendarError('auth', error.type)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

// ---- Sign-in by leaving the page (phones) ----
// A sign-in window does not work reliably in an installed app on a phone (iPhone above all):
// there the app goes to Google itself and Google sends it back with the token in the address.

const RETURN_KEY = 'mt.gcal.return'

/** Phones sign in by going to Google and back. */
export function prefersRedirect(): boolean {
  const media = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  // Only phones and tablets: an app installed on the PC opens Google's window fine.
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (media('(pointer: coarse)') && !media('(any-pointer: fine)'))
}

/** The address Google sends back to; it must be entered in the Google project. */
export function redirectUri(): string {
  // Always the same address, however the app was opened (/tasker, /Tasker/index.html …).
  let path = window.location.pathname.replace(/index\.html$/, '')
  if (!path.endsWith('/')) path += '/'
  if (window.location.hostname === 'minyunstories.github.io') path = '/Tasker/'
  return `${window.location.origin}${path}`
}

export type AfterSignIn = 'connect' | 'login'

export function signInByRedirect(clientId: string, then: AfterSignIn): void {
  const state = crypto.randomUUID()
  localStorage.setItem(RETURN_KEY, JSON.stringify({ state, hash: window.location.hash || '#/', then, clientId }))
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPE,
    include_granted_scopes: 'true',
    state,
  })
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
}

export interface RedirectResult {
  then: AfterSignIn
  clientId: string
  error?: string
}

let lastResult: RedirectResult | null = null

/**
 * Runs once before the app starts: takes Google's answer out of the address, keeps the token
 * and puts back the page that was open. Returns null when there is no answer.
 */
export function finishRedirect(): RedirectResult | null {
  const hash = window.location.hash
  if (!/[#&](access_token|error)=/.test(hash)) return null
  const answer = new URLSearchParams(hash.replace(/^#\/?/, ''))
  let saved: { state: string; hash: string; then: AfterSignIn; clientId: string } | null = null
  try {
    saved = JSON.parse(localStorage.getItem(RETURN_KEY) ?? 'null')
  } catch {
    saved = null
  }
  localStorage.removeItem(RETURN_KEY)
  window.history.replaceState(null, '', `${window.location.pathname}${saved?.hash ?? '#/'}`)
  if (!saved || answer.get('state') !== saved.state) return null
  const token = answer.get('access_token')
  if (token) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, until: Date.now() + Number(answer.get('expires_in') ?? 3600) * 1000 }))
    lastResult = { then: saved.then, clientId: saved.clientId }
  } else {
    lastResult = { then: saved.then, clientId: saved.clientId, error: answer.get('error') ?? 'Anmeldung abgebrochen' }
  }
  return lastResult
}

/** What the last return from Google brought; read once. */
export function takeRedirectResult(): RedirectResult | null {
  const result = lastResult
  lastResult = null
  return result
}

// ---- Calendar API ----

type Fetch = typeof fetch

async function call<T>(token: string, method: string, path: string, body?: unknown, doFetch: Fetch = fetch): Promise<{ status: number; data: T }> {
  let response: Response
  try {
    response = await doFetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new CalendarError('offline', 'Google ist nicht erreichbar')
  }
  if (response.status === 401) {
    forgetToken()
    throw new CalendarError('auth', 'Anmeldung abgelaufen')
  }
  const data = (await response.json().catch(() => ({}))) as T
  return { status: response.status, data }
}

export async function createCalendar(token: string, doFetch?: Fetch): Promise<string> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const result = await call<{ id?: string }>(token, 'POST', '/calendars', { summary: 'Aufgaben', description: 'Aus der Aufgaben-App. Änderungen hier werden überschrieben.', timeZone }, doFetch)
  if (!result.data.id) throw new CalendarError(result.status === 403 ? 'auth' : 'other', `Google antwortet mit ${result.status}`)
  return result.data.id
}

/** Google allows the letters a–v and digits in event ids: the task id as hex. */
export function eventId(taskId: string): string {
  return `mt${[...new TextEncoder().encode(taskId)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

export interface EventBody {
  id: string
  summary: string
  description?: string
  start: { date?: string; dateTime?: string; timeZone?: string }
  end: { date?: string; dateTime?: string; timeZone?: string }
  reminders: { useDefault: boolean; overrides?: { method: 'popup'; minutes: number }[] }
  status: 'confirmed'
  extendedProperties: { private: { mytasks: '1'; hash: string } }
}

function plusMinutes(day: string, time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + minutes
  const d = total >= 1440 ? addDays(day, 1) : day
  const rest = total % 1440
  return `${d}T${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}:00`
}

/** What the calendar should show for a task, or null when the task does not belong there. */
export function eventFor(task: Task, categories: Category[], parents: Map<string, Task>, timeZone: string): EventBody | null {
  if (!task.due || task.status === 'done' || task.deleted) return null
  const parent = task.parentId ? parents.get(task.parentId) : undefined
  if (task.parentId && (!parent || parent.deleted)) return null
  const category = categories.find((c) => c.id === (parent ?? task).categoryId)
  const lines = [task.notes, parent && `Teil von: ${parent.title}`, category && `Liste: ${category.name}`].filter(Boolean)
  const body: Omit<EventBody, 'extendedProperties'> = {
    id: eventId(task.id),
    summary: `${task.priority === 1 ? '‼ ' : ''}${task.title}`,
    ...(lines.length ? { description: lines.join('\n') } : {}),
    start: task.time ? { dateTime: plusMinutes(task.due, task.time, 0), timeZone } : { date: task.due },
    end: task.time ? { dateTime: plusMinutes(task.due, task.time, EVENT_MINUTES), timeZone } : { date: addDays(task.due, 1) },
    // A task with a time rings at that time (or earlier); a whole-day task uses its own choice or the calendar's setting.
    reminders: task.time
      ? { useDefault: false, overrides: [{ method: 'popup', minutes: task.remind ?? 0 }] }
      : task.remind !== undefined
        ? { useDefault: false, overrides: [{ method: 'popup', minutes: task.remind }] }
        : { useDefault: true },
    status: 'confirmed',
  }
  return { ...body, extendedProperties: { private: { mytasks: '1', hash: simpleHash(stableJson(body)) } } }
}

function simpleHash(text: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = Math.imul(h2 ^ c, 0x5bd1e995)
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16)
}

interface ListedEvent {
  id: string
  status?: string
  extendedProperties?: { private?: { hash?: string; mytasks?: string } }
}

async function listEvents(token: string, calendarId: string, doFetch?: Fetch): Promise<ListedEvent[]> {
  const events: ListedEvent[] = []
  let page: string | undefined
  do {
    const params = new URLSearchParams({ maxResults: '2500', showDeleted: 'false', fields: 'items(id,status,extendedProperties),nextPageToken' })
    if (page) params.set('pageToken', page)
    const result = await call<{ items?: ListedEvent[]; nextPageToken?: string }>(token, 'GET', `/calendars/${encodeURIComponent(calendarId)}/events?${params}`, undefined, doFetch)
    if (result.status === 404) throw new CalendarError('not-found', 'Kalender nicht gefunden')
    if (result.status >= 400) throw new CalendarError('other', `Google antwortet mit ${result.status}`)
    events.push(...(result.data.items ?? []))
    page = result.data.nextPageToken
  } while (page)
  return events
}

export interface MirrorResult {
  written: number
  removed: number
}

/** Brings the calendar in line with the tasks. Safe to repeat; only differences are sent. */
export async function mirror(token: string, calendarId: string, tasks: Task[], categories: Category[], doFetch?: Fetch): Promise<MirrorResult> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const parents = new Map(tasks.map((t) => [t.id, t]))
  const wanted = new Map<string, EventBody>()
  for (const task of tasks) {
    const event = eventFor(task, categories, parents, timeZone)
    if (event) wanted.set(event.id, event)
  }
  const existing = await listEvents(token, calendarId, doFetch)
  const base = `/calendars/${encodeURIComponent(calendarId)}/events`
  let written = 0
  let removed = 0

  // Only events this app wrote; anything entered by hand in the calendar stays.
  const have = new Map(existing.filter((e) => e.status !== 'cancelled' && e.extendedProperties?.private?.mytasks === '1').map((e) => [e.id, e.extendedProperties?.private?.hash]))
  for (const [id, event] of wanted) {
    if (have.get(id) === event.extendedProperties.private.hash) continue
    // Update first: it also brings back an event that was deleted before (its id stays taken).
    const updated = await call(token, 'PUT', `${base}/${id}`, event, doFetch)
    if (updated.status === 404) {
      const inserted = await call(token, 'POST', base, event, doFetch)
      if (inserted.status >= 400) throw new CalendarError('other', `Google antwortet mit ${inserted.status}`)
    } else if (updated.status >= 400) throw new CalendarError('other', `Google antwortet mit ${updated.status}`)
    written++
  }
  for (const id of have.keys()) {
    if (wanted.has(id)) continue
    const result = await call(token, 'DELETE', `${base}/${id}`, undefined, doFetch)
    if (result.status >= 400 && result.status !== 404 && result.status !== 410) throw new CalendarError('other', `Google antwortet mit ${result.status}`)
    removed++
  }
  return { written, removed }
}
