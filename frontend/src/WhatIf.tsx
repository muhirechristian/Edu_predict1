import { useEffect, useState } from 'react'
import { api, type Prediction, type Student } from './api'
import { CLASS_COLOURS } from './charts'
import { Bar, Card, ErrorNote, percent } from './ui'

const SLIDERS = [
  ['attendance_rate', 'Attendance (%)', 100],
  ['study_hours_per_week', 'Study hours per week', 40],
  ['assignment_completion', 'Assignments completed (%)', 100],
  ['previous_term_score', 'Previous term score', 100],
  ['continuous_assessment_score', 'Continuous assessment score', 100],
  ['distance_to_school_km', 'Distance to school (km)', 20],
] as const

const START: Student = {
  attendance_rate: 80, study_hours_per_week: 10, assignment_completion: 70, previous_term_score: 55,
  continuous_assessment_score: 55, distance_to_school_km: 3, has_textbooks: 'yes', school_location: 'rural',
}

export default function WhatIf() {
  const [student, setStudent] = useState<Student>(START)
  const [result, setResult] = useState<Prediction>()
  const [error, setError] = useState('')

  // Ask the model shortly after the sliders stop moving.
  useEffect(() => {
    let stale = false
    const timer = setTimeout(() => {
      api.whatIf(student).then(
        (r) => { if (!stale) { setResult(r); setError('') } },
        (e: Error) => { if (!stale) { setResult(undefined); setError(e.message) } })
    }, 250)
    return () => { stale = true; clearTimeout(timer) }
  }, [student])

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Move the sliders">
        {SLIDERS.map(([name, label, max]) => (
          <label key={name} className="mb-3 block text-sm font-medium">
            <span className="flex justify-between"><span>{label}</span><strong>{student[name]}</strong></span>
            <input type="range" min={0} max={max} step={1} value={student[name] ?? 0} className="w-full accent-emerald-600"
              onChange={(e) => setStudent({ ...student, [name]: Number(e.target.value) })} />
          </label>
        ))}
        <div className="flex flex-wrap gap-4 text-sm font-medium">
          {([['has_textbooks', 'Textbooks', ['yes', 'no']], ['school_location', 'Location', ['rural', 'urban']]] as const).map(([name, label, options]) => (
            <fieldset key={name}>
              <legend>{label}</legend>
              {options.map((o) => (
                <button key={o} type="button" aria-pressed={student[name] === o} onClick={() => setStudent({ ...student, [name]: o })}
                  className={`mr-1 rounded-full px-4 py-1 ${student[name] === o ? 'bg-emerald-700 text-white' : 'bg-slate-100'}`}>{o}</button>
              ))}
            </fieldset>
          ))}
        </div>
      </Card>
      <Card title="What the model says">
        {error && <ErrorNote message={error} />}
        {result && (
          <div aria-live="polite">
            <p className="mb-4 rounded-xl p-4 text-center text-2xl font-bold text-white" style={{ background: CLASS_COLOURS[result.predicted_category] }}>
              {result.predicted_category}
            </p>
            {Object.entries(result.probabilities).map(([name, p]) => <Bar key={name} label={name} share={p} text={percent(p)} colour={CLASS_COLOURS[name]} />)}
          </div>
        )}
        <p className="mt-3 text-sm text-slate-600">
          This explores how the <strong>model</strong> reacts. It does not show that changing something in a real student's life would change their result. Nothing here is saved.
        </p>
      </Card>
    </div>
  )
}
