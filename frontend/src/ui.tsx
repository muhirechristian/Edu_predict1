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
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/5">
      <h2 className="mb-3 text-base font-semibold tracking-tight">{title}</h2>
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

export const Loading = () => (
  <div role="status" className="grid animate-pulse gap-3">
    <span className="text-slate-600">Loading…</span>
    <div className="h-24 rounded-2xl bg-slate-200" />
    <div className="h-40 rounded-2xl bg-slate-200" />
  </div>
)

export const percent = (value: number) => `${(value * 100).toFixed(1)}%`

export function Bar({ label, share, text, colour }: { label: string; share: number; text: string; colour?: string }) {
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between gap-3 text-sm"><span>{label}</span><span>{text}</span></div>
      <div className="h-3 rounded bg-slate-200" aria-hidden="true">
        <div className="h-3 rounded bg-emerald-700 transition-all duration-500" style={{ width: `${share * 100}%`, background: colour }} />
      </div>
    </div>
  )
}

export const button =
  'rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50'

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
