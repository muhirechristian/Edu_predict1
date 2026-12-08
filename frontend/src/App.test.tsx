// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Predict from './pages/Predict'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function fill(container: HTMLElement) {
  const set = (name: string, value: string) =>
    fireEvent.change(container.querySelector(`[name=${name}]`)!, { target: { value } })
  set('previous_term_score', '60')
  set('continuous_assessment_score', '62')
  set('distance_to_school_km', '3')
  set('has_textbooks', 'yes')
  set('school_location', 'rural')
}

function stubApi(predictResponse: () => Response) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
    url === '/api/predict' ? predictResponse()
      : url.endsWith('/explanation') ? json({ category: 'Developing', base_probability: 0.4, probability: 0.8,
        contributions: [{ feature: 'previous_term_score', value: 60, contribution: 0.4 }] })
        : json([]))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('empty optional boxes are sent as null and the result is shown', async () => {
  const fetchMock = stubApi(() => json({ id: 7, model_id: 1, predicted_category: 'Developing', probabilities: { Developing: 0.8 } }, 201))
  const { container } = render(<Predict />)
  fill(container)
  fireEvent.submit(container.querySelector('form')!)
  expect(await screen.findByText('Predicted: Developing')).toBeTruthy()
  expect(await screen.findByText('Why the model said Developing')).toBeTruthy()
  const call = fetchMock.mock.calls.find(([url]) => url === '/api/predict')!
  const sent = JSON.parse(String(call[1]!.body))
  expect(sent.attendance_rate).toBeNull()
  expect(sent.previous_term_score).toBe(60)
})

test('a backend failure shows an error and no prediction', async () => {
  stubApi(() => json({ detail: 'No trained model yet.' }, 409))
  const { container } = render(<Predict />)
  fill(container)
  fireEvent.submit(container.querySelector('form')!)
  expect((await screen.findByRole('alert')).textContent).toContain('No trained model yet.')
  expect(screen.queryByText(/^Predicted:/)).toBeNull()
})
