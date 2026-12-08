import { useState } from 'react'
import { api, words } from '../api'
import { Bar, Card, ErrorNote, Loading, useLoad } from '../ui'

function Scatter({ points, label }: { points: [number, number][]; label: string }) {
  const xs = points.map((p) => p[0])
  const low = Math.min(...xs)
  const span = Math.max(...xs) - low || 1
  const reach = Math.max(...points.map((p) => Math.abs(p[1]))) || 1
  return (
    <figure>
      <svg viewBox="0 0 320 200" className="w-full max-w-xl" role="img" aria-label={`Effect of ${label} on the At-Risk percentage`}>
        <line x1="40" y1="100" x2="310" y2="100" className="stroke-slate-400" strokeDasharray="4" />
        {points.map(([x, y], i) => (
          <circle key={i} cx={45 + ((x - low) / span) * 260} cy={100 - (y / reach) * 85} r="3" className="fill-emerald-700" opacity="0.6" />
        ))}
        <g className="fill-slate-600 text-[10px]">
          <text x="2" y="18">+{(reach * 100).toFixed(0)}</text>
          <text x="2" y="104">0</text>
          <text x="2" y="190">−{(reach * 100).toFixed(0)}</text>
          <text x="45" y="198">{low}</text>
          <text x="310" y="198" textAnchor="end">{low + span}</text>
        </g>
      </svg>
      <figcaption className="text-sm text-slate-600">
        Each dot is a test student. Left to right: {label}. Above the dashed line, that value pushed the model towards At-Risk; below, away from it (percentage points).
      </figcaption>
    </figure>
  )
}

export default function Explain() {
  const { data, error, reload } = useLoad(api.globalExplanation)
  const [feature, setFeature] = useState('previous_term_score')
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />
  const largest = data.importance[0].mean_abs_shap || 1

  return (
    <div className="grid gap-4">
      <Card title="What the model relies on">
        <p className="mb-3 text-sm text-slate-600">
          Model #{data.model_id} ({words(data.algorithm)}), averaged over {data.students} test students. The number is how many percentage points a feature typically moves a category's probability.
        </p>
        {data.importance.map((i) => (
          <Bar key={i.feature} label={words(i.feature)} share={i.mean_abs_shap / largest} text={`${(i.mean_abs_shap * 100).toFixed(1)} points`} />
        ))}
        <p className="text-sm text-slate-600">Importance to the model is not proof that a feature causes performance. Related features can share credit.</p>
      </Card>
      <Card title="Summary: which values push towards At-Risk">
        <img src={`/api/reports/explainability/charts/shap-summary.png?v=${data.model_id}`} className="w-full"
          alt="SHAP summary plot of each feature's effect on the At-Risk probability for each test student" />
        <p className="text-sm text-slate-600">
          Each dot is a student. Right of zero pushes towards At-Risk, left away from it. Dark means a high value, light a low one, grey unknown. For yes/no and rural/urban, dark means yes or urban.
        </p>
      </Card>
      <Card title="How one feature affects At-Risk">
        <label className="mb-3 block text-sm font-medium">
          Feature
          <select value={feature} onChange={(e) => setFeature(e.target.value)} className="ml-2 rounded-lg border border-slate-300 bg-white p-2">
            {Object.keys(data.dependence).map((f) => <option key={f} value={f}>{words(f)}</option>)}
          </select>
        </label>
        <Scatter points={data.dependence[feature]} label={words(feature).toLowerCase()} />
      </Card>
      <Card title="Explaining one student">
        <p>Make a prediction in the <a href="#predict" className="font-semibold underline">Prediction Studio</a>. Its explanation appears under the result.</p>
      </Card>
    </div>
  )
}
