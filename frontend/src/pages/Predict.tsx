import { useState, type FormEvent } from 'react'
import Batch from '../Batch'
import Explanation from '../Explanation'
import WhatIf from '../WhatIf'
import { api, type Prediction, type Student } from '../api'
import { Bar, button, Card, ErrorNote, History, percent, useLoad } from '../ui'

const NUMBERS = [
  { name: 'attendance_rate', label: 'Attendance (%)', max: 100, optional: true },
  { name: 'study_hours_per_week', label: 'Study hours per week', max: 80, optional: true },
  { name: 'assignment_completion', label: 'Assignments completed (%)', max: 100, optional: true },
  { name: 'previous_term_score', label: 'Previous term score (0–100)', max: 100 },
  { name: 'continuous_assessment_score', label: 'Continuous assessment score (0–100)', max: 100 },
  { name: 'distance_to_school_km', label: 'Distance to school (km)', max: 100 },
]
const CHOICES = [
  { name: 'has_textbooks', label: 'Has textbooks', options: ['yes', 'no'] },
  { name: 'school_location', label: 'School location', options: ['rural', 'urban'] },
]
const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2'

const TABS = ['One student', 'What-if explorer', 'Batch from CSV']

export default function Predict() {
  const [tab, setTab] = useState(TABS[0])
  const [result, setResult] = useState<Prediction>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const history = useLoad(api.predictions)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const student: Record<string, string | number | null> = {}
    // An empty box means "unknown" (null), not zero.
    for (const { name } of NUMBERS) student[name] = form.get(name) === '' ? null : Number(form.get(name))
    for (const { name } of CHOICES) student[name] = String(form.get(name))

    setBusy(true)
    setError('')
    setResult(undefined) // never leave an old result beside a failed request
    try {
      setResult(await api.predict(student as unknown as Student))
      history.reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const tabs = (
    <div role="tablist" className="mb-4 flex flex-wrap gap-2">
      {TABS.map((t) => (
        <button key={t} role="tab" aria-selected={t === tab} onClick={() => { setTab(t); setResult(undefined) }}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${t === tab ? 'bg-emerald-700 text-white' : 'bg-white hover:bg-slate-100'}`}>{t}</button>
      ))}
    </div>
  )
  if (tab === TABS[1]) return <>{tabs}<WhatIf /></>
  if (tab === TABS[2]) return <>{tabs}<Batch /></>

  return (
    <>
    {tabs}
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Student indicators">
        <form onSubmit={submit} onChange={() => setResult(undefined)} className="grid gap-3">
          {NUMBERS.map((n) => (
            <label key={n.name} className="text-sm font-medium">
              {n.label}{n.optional && ' (leave empty if unknown)'}
              <input name={n.name} type="number" step="any" min={0} max={n.max} required={!n.optional} className={field} />
            </label>
          ))}
          {CHOICES.map((c) => (
            <label key={c.name} className="text-sm font-medium">
              {c.label}
              <select name={c.name} required defaultValue="" className={field}>
                <option value="" disabled>Choose…</option>
                {c.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
          <button className={button} disabled={busy}>{busy ? 'Predicting…' : 'Predict'}</button>
        </form>
      </Card>
      <Card title="Result">
        {error && <ErrorNote message={error} />}
        {!error && !result && <p className="text-slate-600">Fill in the form and press Predict.</p>}
        {result && (
          <div role="status">
            <p className="mb-3 text-xl font-bold">Predicted: {result.predicted_category}</p>
            {Object.entries(result.probabilities).map(([name, p]) => <Bar key={name} label={name} share={p} text={percent(p)} />)}
            <p className="text-sm text-slate-600">
              These percentages show how strongly the model leans to each category. They are not guarantees, and this is an estimate, not an actual result. Saved as prediction #{result.id}.
            </p>
            <Explanation key={result.id} predictionId={result.id} />
          </div>
        )}
      </Card>
      <div className="min-w-0 md:col-span-2">
        <Card title="Prediction history">
          {history.error ? <ErrorNote message={history.error} retry={history.reload} /> : <History items={history.data ?? []} />}
        </Card>
      </div>
    </div>
    </>
  )
}
