import { api, words, type Rate } from '../api'
import { Bar, Card, ErrorNote, Loading, percent, useLoad } from '../ui'

const METRICS = [
  { key: 'accuracy', label: 'Accuracy', meaning: 'Share of all students given the right category.' },
  { key: 'precision', label: 'Precision', meaning: 'Of those flagged At-Risk, the share who really were.' },
  { key: 'recall', label: 'Recall', meaning: 'Of the really At-Risk students, the share the model found.' },
  { key: 'false_positive_rate', label: 'False-positive rate', meaning: 'Of students not At-Risk, the share wrongly flagged.' },
  { key: 'false_negative_rate', label: 'False-negative rate', meaning: 'Of the really At-Risk students, the share the model missed.' },
] as const

const show = (r: Rate) =>
  r.value === null ? 'not defined' : `${percent(r.value)} (${r.count}/${r.out_of}; likely ${percent(r.low!)}–${percent(r.high!)})`

export default function Fairness() {
  const { data, error, reload } = useLoad(api.fairness)
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />

  return (
    <div className="grid gap-4">
      <Card title="Fairness analysis">
        <p className="text-sm">
          Model #{data.model_id} ({words(data.algorithm)}) on {data.test_students} test students. Precision, recall and the error rates refer to At-Risk.
        </p>
        <ul className="mt-2 text-sm text-slate-600">
          {METRICS.map((m) => <li key={m.key}><strong>{m.label}:</strong> {m.meaning}</li>)}
        </ul>
      </Card>
      {data.missing_attributes.length > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          No group information for: {data.missing_attributes.join(', ')}. It is not guessed, so those groups are not checked.
        </p>
      )}
      {data.attributes.map((a) => (
        <Card key={a.attribute} title={`By ${words(a.attribute).toLowerCase()}`}>
          <p className="mb-3 text-sm text-slate-600">
            {a.used_by_model ? 'The model uses this as an input.' : 'The model does not use this as an input. Its errors can still differ between groups.'}
          </p>
          {Object.values(a.groups).some((g) => g.small_sample) && (
            <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm">
              Small sample: a group has fewer than {data.small_sample_threshold} students or At-Risk students. Do not draw conclusions from it.
            </p>
          )}
          {METRICS.map((m) => (
            <div key={m.key} className="mb-4">
              <h3 className="font-semibold">{m.label}{a.gaps[m.key] !== null && `: gap ${(a.gaps[m.key]! * 100).toFixed(1)} points`}</h3>
              {Object.entries(a.groups).map(([name, g]) => (
                <Bar key={name} label={`${name} (${g.students} students)`} share={g[m.key].value ?? 0} text={show(g[m.key])} />
              ))}
            </div>
          ))}
        </Card>
      ))}
      <Card title="Read before drawing conclusions">
        <ul className="list-disc pl-5 text-sm">
          <li>These results describe only the dataset the model was trained on. Synthetic data says nothing about real students.</li>
          <li>A small gap does not show the model is fair. A large one may be chance, especially when the likely ranges overlap.</li>
          <li>Fairness measures can conflict; improving one can worsen another.</li>
          <li>Next steps with real, authorised data: larger samples, review by teachers and affected communities, and checking whether the labels themselves are fair.</li>
          <li>Never penalise a student because of these numbers.</li>
        </ul>
      </Card>
    </div>
  )
}
