import { useState, type FormEvent } from 'react'
import { api } from './api'
import { button, ErrorNote } from './ui'

export default function Login({ done }: { done: () => void }) {
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await api.login(String(new FormData(event.currentTarget).get('password')))
      done()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <main className="mx-auto mt-24 max-w-sm p-4">
      <form onSubmit={submit} className="rise grid gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
        <h1 className="text-2xl font-bold">EduPredict Rwanda</h1>
        <label className="text-sm font-medium">Password
          <input name="password" type="password" required autoComplete="current-password" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2" />
        </label>
        {error && <ErrorNote message={error} />}
        <button className={button}>Sign in</button>
      </form>
    </main>
  )
}
