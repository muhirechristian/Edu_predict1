import { ArrowRight } from 'lucide-react'
import { api, words } from '../api'
import { Donut, Stat } from '../charts'
import { Card, ErrorNote, History, Loading, percent, useLoad } from '../ui'

const load = () => Promise.all([api.dataset(), api.models(), api.predictions()])

export default function Overview() {
  const { data, error, reload } = useLoad(load)
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />
  const [dataset, models, predictions] = data
  const active = models.find((m) => m.is_active)
  const missing = Object.values(dataset.missing_values).reduce((a, b) => a + b, 0)
  const risk = dataset.class_distribution['At-Risk'] ?? 0

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={dataset.rows.toLocaleString()} note={dataset.name} />
        <Stat label="Features" value={String(dataset.features.length)} note={`${missing} missing values`} />
        <Stat label="Test accuracy" value={active ? percent(active.metrics.test_accuracy) : '—'} note={active ? `Macro F1 ${active.metrics.test_f1_macro.toFixed(3)}` : 'No model yet'} />
        <Stat label="Model in use" value={active ? words(active.algorithm) : 'None'} note={active ? `#${active.id}${active.dataset_id !== dataset.dataset_id ? ', trained on another dataset' : ''}` : 'Train one to begin'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Performance categories"><Donut values={dataset.class_distribution} /></Card>
        <Card title="What stands out">
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>{percent(risk / dataset.rows)} of students in this dataset are labelled At-Risk.</li>
            <li>{missing ? `${missing} values are missing; the model fills them from training data.` : 'No values are missing.'}</li>
            <li>{active ? `The model in use was right for ${percent(active.metrics.test_accuracy)} of ${active.metrics.test_rows} unseen students, so it is often wrong.` : 'No model has been trained yet.'}</li>
          </ul>
          <p className="mt-4 flex flex-wrap gap-4 font-semibold">
            <a href="#predict" className="flex items-center gap-1 text-emerald-700 hover:underline">Try a prediction <ArrowRight className="h-4 w-4" /></a>
            <a href={active ? '#explain' : '#models'} className="flex items-center gap-1 text-emerald-700 hover:underline">{active ? 'See why it predicts' : 'Train a model'} <ArrowRight className="h-4 w-4" /></a>
          </p>
          <p className="mt-3 text-xs text-slate-600">{dataset.provenance}</p>
        </Card>
      </div>
      <Card title="Recent predictions"><History items={predictions} /></Card>
    </div>
  )
}
