import { useCallback, useEffect, useState, type ReactNode } from 'react'

/** Loads data from the backend and tracks loading and error states. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    setError('')
    load().then(setData, (e: Error) => setError(e.message))
  }, [load])
  useEffect(reload, [reload])
  return { data, error, reload }
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export function ErrorNote({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">
      {message}
      {retry && <button onClick={retry} className="ml-3 font-semibold underline">Try again</button>}
    </div>
  )
}

export const Loading = () => <p role="status" className="text-slate-600">Loading…</p>

export const percent = (value: number) => `${(value * 100).toFixed(1)}%`

export function Bar({ label, share, text }: { label: string; share: number; text: string }) {
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between gap-3 text-sm"><span>{label}</span><span>{text}</span></div>
      <div className="h-3 rounded bg-slate-200" aria-hidden="true">
        <div className="h-3 rounded bg-emerald-700" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  )
}

export const button =
  'rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50'

export function History({ items }: { items: import('./api').SavedPrediction[] }) {
  if (items.length === 0) return <p className="text-slate-600">No predictions yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
        <thead><tr className="border-b"><th className="py-2">#</th><th>Time (UTC)</th><th>Model</th><th>Predicted category</th></tr></thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id} className="border-b border-slate-100">
              <td className="py-2">{p.id}</td><td>{p.created_at}</td><td>#{p.model_id}</td><td>{p.predicted_category}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
