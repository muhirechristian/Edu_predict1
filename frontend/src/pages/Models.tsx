import { useState } from 'react'
import { api, words } from '../api'
import { Bar, button, Card, ErrorNote, Loading, percent, useLoad } from '../ui'

const CHOICES = [
  ['cv_macro_f1_mean', 'CV macro F1 (use this to choose)'],
  ['test_accuracy', 'Test accuracy'],
  ['test_f1_macro', 'Test macro F1'],
  ['test_roc_auc_ovr', 'Test ROC-AUC'],
] as const

export default function Models() {
  const { data: models, error, reload } = useLoad(api.models)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [selectedId, setSelectedId] = useState<number>()
  const [tune, setTune] = useState(false)
  const [metric, setMetric] = useState<(typeof CHOICES)[number][0]>('cv_macro_f1_mean')

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setActionError('')
    try {
      await action()
      reload()
    } catch (e) {
      setActionError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorNote message={error} retry={reload} />
  if (!models) return <Loading />
  const selected = models.find((m) => m.id === selectedId) ?? models.find((m) => m.is_active)

  return (
    <div className="grid gap-4">
      <Card title="Training">
        <p className="mb-3 text-sm text-slate-600">
          Trains four algorithms. It can take a minute or more. The model in use stays in use until you choose another.
        </p>
        <label className="mb-3 block text-sm">
          <input type="checkbox" className="mr-2" checked={tune} onChange={(e) => setTune(e.target.checked)} />
          Also search for better settings (hyperparameter tuning; several times slower)
        </label>
        <button className={button} disabled={busy} onClick={() => run(() => api.train(tune))}>{busy ? 'Working…' : 'Train models'}</button>
        {actionError && <div className="mt-3"><ErrorNote message={actionError} /></div>}
      </Card>
      {models.length > 0 && (
        <Card title="Compare at a glance">
          <select aria-label="Metric to compare" value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}
            className="mb-3 rounded-lg border border-slate-300 bg-white p-2 text-sm">
            {CHOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          {models.slice(0, 8).map((m) => (
            <button key={m.id} className="block w-full rounded px-1 text-left hover:bg-slate-100" onClick={() => setSelectedId(m.id)}>
              <Bar label={`#${m.id} ${words(m.algorithm)}${m.metrics.tuned ? ' (tuned)' : ''}${m.is_active ? ', in use' : ''}`}
                share={m.metrics[metric]} text={m.metrics[metric].toFixed(3)} />
            </button>
          ))}
          <p className="text-xs text-slate-600">The latest 8 models. Bars start at zero.</p>
        </Card>
      )}
      <Card title="Comparison">
        {models.length === 0 ? <p className="text-slate-600">No models yet.</p> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead>
                  <tr className="border-b">
                    {['Model', 'Dataset', 'CV macro F1', 'Test accuracy', 'Precision', 'Recall', 'Test macro F1', 'Weighted F1', 'ROC-AUC', 'Train time', 'Status'].map((h) => <th key={h} className="p-2">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {models.map((m) => (
                    <tr key={m.id} className={`border-b border-slate-100 ${m === selected ? 'bg-emerald-50' : ''}`}>
                      <td className="p-2"><button className="underline" onClick={() => setSelectedId(m.id)}>#{m.id} {words(m.algorithm)}</button></td>
                      <td className="p-2">{m.dataset_id}</td>
                      <td className="p-2">{m.metrics.cv_macro_f1_mean.toFixed(3)} ± {m.metrics.cv_macro_f1_std.toFixed(3)}</td>
                      <td className="p-2">{percent(m.metrics.test_accuracy)}</td>
                      <td className="p-2">{percent(m.metrics.test_precision_macro)}</td>
                      <td className="p-2">{percent(m.metrics.test_recall_macro)}</td>
                      <td className="p-2">{m.metrics.test_f1_macro.toFixed(3)}</td>
                      <td className="p-2">{m.metrics.test_f1_weighted.toFixed(3)}</td>
                      <td className="p-2">{m.metrics.test_roc_auc_ovr.toFixed(3)}</td>
                      <td className="p-2">{m.metrics.train_seconds.toFixed(2)} s</td>
                      <td className="p-2">
                        {m.is_active ? <strong>In use</strong> : <button className="font-semibold underline" disabled={busy} onClick={() => run(() => api.activate(m.id))}>Use this model</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Choose by CV macro F1 (average score over 5 splits of the training data). Test scores are a final check and should not be used to choose. Only compare models trained on the same dataset. Click a model name to see its errors.
            </p>
          </>
        )}
      </Card>
      {selected && (
        <Card title={`Confusion matrix: #${selected.id} ${words(selected.algorithm)}`}>
          <div className="overflow-x-auto">
            <table className="text-center text-sm">
              <thead>
                <tr><th className="p-2 text-left">Actual (rows) / Predicted (columns)</th>{selected.metrics.confusion_matrix.labels.map((l) => <th key={l} className="p-2">{l}</th>)}</tr>
              </thead>
              <tbody>
                {selected.metrics.confusion_matrix.rows_are_actual.map((row, i) => (
                  <tr key={i}>
                    <th className="p-2 text-left">{selected.metrics.confusion_matrix.labels[i]}</th>
                    {row.map((count, j) => <td key={j} className={`border border-slate-200 p-3 ${i === j ? 'bg-emerald-100 font-bold' : ''}`}>{count}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-slate-600">Highlighted cells are correct. The others are mistakes on the test students.</p>
        </Card>
      )}
      {selected?.metrics.calibration && (
        <Card title={`Can the probabilities be trusted? #${selected.id}`}>
          <p className="mb-2 text-sm">
            Brier score {selected.metrics.calibration.brier_score.toFixed(3)} (0 is perfect, lower is better).
            {selected.metrics.tuned && ` Chosen settings: ${JSON.stringify(selected.metrics.chosen_settings)}.`}
          </p>
          <div className="overflow-x-auto">
            <table className="text-sm [&_td]:p-2 [&_th]:p-2">
              <thead><tr><th>Model said At-Risk</th><th>Students</th><th>Average said</th><th>Actually At-Risk</th></tr></thead>
              <tbody>
                {selected.metrics.calibration.at_risk_bins.map((b) => (
                  <tr key={b.from} className="border-t border-slate-100">
                    <td>{percent(b.from)}–{percent(b.to)}</td><td>{b.students}</td><td>{percent(b.predicted)}</td><td>{percent(b.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-slate-600">The last two columns should be close. Rows with few students are unreliable.</p>
        </Card>
      )}
    </div>
  )
}
