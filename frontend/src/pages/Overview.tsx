import { api, words } from '../api'
import { Bar, Card, ErrorNote, History, Loading, percent, useLoad } from '../ui'

const load = () => Promise.all([api.dataset(), api.models(), api.predictions()])

export default function Overview() {
  const { data, error, reload } = useLoad(load)
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />
  const [dataset, models, predictions] = data
  const active = models.find((m) => m.is_active)

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Dataset">
        <p className="font-medium">{dataset.name}</p>
        <p>{dataset.rows.toLocaleString()} students, {dataset.features.length} features, {dataset.duplicate_rows} duplicate rows.</p>
        <p className="mt-2 text-sm text-slate-600">{dataset.provenance}</p>
      </Card>
      <Card title="Active model">
        {active ? (
          <>
            <p className="font-medium">{words(active.algorithm)} (model #{active.id})</p>
            <p>Test accuracy {percent(active.metrics.test_accuracy)}, test macro F1 {active.metrics.test_f1_macro.toFixed(3)}</p>
            <p className="mt-2 text-sm text-slate-600">Measured on {active.metrics.test_rows} students the model did not learn from.{active.dataset_id !== dataset.dataset_id && ' This model was trained on a different dataset from the selected one.'}</p>
          </>
        ) : (
          <p>No model is trained yet. <a href="#models" className="font-semibold underline">Train one</a>.</p>
        )}
      </Card>
      <Card title="Performance categories">
        {Object.entries(dataset.class_distribution).map(([name, count]) => (
          <Bar key={name} label={name} share={count / dataset.rows} text={`${count} (${percent(count / dataset.rows)})`} />
        ))}
      </Card>
      <Card title="Missing values">
        <ul className="text-sm">
          {Object.entries(dataset.missing_values).map(([name, count]) => (
            <li key={name} className="flex justify-between border-b border-slate-100 py-1"><span>{words(name)}</span><span>{count}</span></li>
          ))}
        </ul>
      </Card>
      <div className="min-w-0 md:col-span-2">
        <Card title="Recent predictions"><History items={predictions} /></Card>
      </div>
    </div>
  )
}
