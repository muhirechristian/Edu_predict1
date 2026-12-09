// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  location.hash = ''
})

async function open(hash: string) {
  await act(async () => {
    location.hash = hash
    dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

// Every page that loads data must say so when the backend is down, not show empty or invented results.
test.each(['overview', 'datasets', 'analytics', 'predict', 'models', 'explain', 'fairness', 'reports'])(
  'the %s page reports an unreachable backend', async (page) => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    render(<App />)
    await open(`#${page}`)
    expect((await screen.findAllByRole('alert'))[0].textContent).toContain('Cannot reach the server')
  })

test('navigation marks the current page and documentation works without the backend', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
  render(<App />)
  await open('#docs')
  expect(screen.getByRole('link', { name: 'Documentation' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('heading', { name: 'Technical methodology' })).toBeTruthy()
})

test('a protected server shows the sign-in screen, not the data', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session'
    ? new Response(JSON.stringify({ login_required: true, signed_in: false }))
    : new Response(JSON.stringify({ detail: 'Please sign in.' }), { status: 401 })))
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy()
  expect(screen.queryByRole('navigation')).toBeNull()
})
