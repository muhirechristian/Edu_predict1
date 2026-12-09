import { TrendingDown, TrendingUp } from 'lucide-react'
import { useCallback } from 'react'
import { api, words, type Contribution } from './api'
import { ErrorNote, Loading, percent, useLoad } from './ui'

function Row({ item, largest }: { item: Contribution; largest: number }) {
  const up = item.contribution >= 0
  return (
    <li className="border-b border-slate-100 py-2">
      <div className="flex justify-between gap-3 text-sm">
        <span>{words(item.feature)}: {item.value ?? 'unknown'}</span>
        <span className={`flex items-center gap-1 ${up ? 'text-emerald-700' : 'text-amber-700'}`}>
          {up ? <TrendingUp className="h-4 w-4" aria-label="raises" /> : <TrendingDown className="h-4 w-4" aria-label="lowers" />}
          {up ? '+' : '−'}{Math.abs(item.contribution * 100).toFixed(1)} points
        </span>
      </div>
      <div className={`mt-1 h-2 rounded ${up ? 'bg-emerald-700' : 'bg-amber-600'}`} aria-hidden="true"
        style={{ width: `${(Math.abs(item.contribution) / largest) * 100}%` }} />
    </li>
  )
}

export default function Explanation({ predictionId }: { predictionId: number }) {
  const load = useCallback(() => api.explanation(predictionId), [predictionId])
  const { data, error, reload } = useLoad(load)
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />
  const largest = Math.max(...data.contributions.map((c) => Math.abs(c.contribution))) || 1

  return (
    <div className="mt-4">
      <h3 className="font-semibold">Why the model said {data.category}</h3>
      <p className="my-1 text-sm text-slate-600">
        The average over a sample of training students is {percent(data.base_probability)} for {data.category}. This student gets {percent(data.probability)}.
        Rising arrows raised that percentage and falling arrows lowered it (SHAP values).
      </p>
      <ul>{data.contributions.map((c) => <Row key={c.feature} item={c} largest={largest} />)}</ul>
      <p className="mt-2 text-sm text-slate-600">
        This describes the model, not causes. Changing one of these things in real life may not change a student's result.
      </p>
    </div>
  )
}
