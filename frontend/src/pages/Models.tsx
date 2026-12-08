import { useState } from 'react'
import { api, words } from '../api'
import { button, Card, ErrorNote, Loading, percent, useLoad } from '../ui'

export default function Models() {
  const { data: models, error, reload } = useLoad(api.models)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [selectedId, setSelectedId] = useState<number>()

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
        <button className={button} disabled={busy} onClick={() => run(api.train)}>{busy ? 'Working…' : 'Train models'}</button>
        {actionError && <div className="mt-3"><ErrorNote message={actionError} /></div>}
      </Card>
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
                <tr><th className="p-2 text-left">Actual ↓ / Predicted →</th>{selected.metrics.confusion_matrix.labels.map((l) => <th key={l} className="p-2">{l}</th>)}</tr>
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
    </div>
  )
}
