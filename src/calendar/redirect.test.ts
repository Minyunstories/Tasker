import { beforeEach, expect, test, vi } from 'vitest'
import { finishRedirect, signInByRedirect, storedToken, takeRedirectResult } from './google'

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/Tasker/#/einstellungen')
})

test('phone sign-in: goes to Google and, back again, keeps the token and the page', () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign, origin: window.location.origin, pathname: '/Tasker/', hash: '#/einstellungen' })
  signInByRedirect('client-1', 'connect')
  vi.unstubAllGlobals()
  const url = new URL(assign.mock.calls[0][0])
  expect(url.host).toBe('accounts.google.com')
  expect(url.searchParams.get('redirect_uri')).toMatch(/\/Tasker\/$/)
  expect(url.searchParams.get('response_type')).toBe('token')
  const state = url.searchParams.get('state')!

  window.history.replaceState(null, '', `/Tasker/#state=${state}&access_token=abc&token_type=Bearer&expires_in=3599`)
  expect(finishRedirect()).toEqual({ then: 'connect', clientId: 'client-1' })
  expect(storedToken()).toBe('abc')
  expect(window.location.hash).toBe('#/einstellungen')
  expect(takeRedirectResult()).toEqual({ then: 'connect', clientId: 'client-1' })
  expect(takeRedirectResult()).toBeNull()
})

test('an answer with a wrong state is ignored', () => {
  window.history.replaceState(null, '', '/Tasker/#state=fremd&access_token=abc')
  expect(finishRedirect()).toBeNull()
  expect(storedToken()).toBeNull()
  expect(window.location.hash).toBe('#/')
})
