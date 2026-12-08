import { useRef, useState } from 'react'
import { api, words, type BatchPreview, type BatchResult, type InvalidRow } from './api'
import { download, FEATURES, resultsCsv, TEMPLATE } from './csv'
import { Bar, button, Card, ErrorNote, percent } from './ui'

const link = 'font-semibold underline'

function Invalid({ rows }: { rows: InvalidRow[] }) {
  if (rows.length === 0) return null
  return (
    <div className="my-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <strong>{rows.length} row(s) cannot be predicted:</strong>
      <ul className="max-h-40 overflow-auto">
        {rows.map((r) => <li key={r.row}>Row {r.row}{r.reference && ` (${r.reference})`}: {r.errors.join('; ')}</li>)}
      </ul>
    </div>
  )
}

export default function Batch() {
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState<BatchPreview>()
  const [result, setResult] = useState<BatchResult>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const latest = useRef<File>(undefined)

  async function run<T>(request: () => Promise<T>, done: (value: T) => void, forFile: File) {
    setBusy(true)
    setError('')
    try {
      const value = await request()
      if (latest.current === forFile) done(value) // ignore answers about a file since replaced
    } catch (e) {
      if (latest.current === forFile) setError((e as Error).message)
    } finally {
      if (latest.current === forFile) setBusy(false)
    }
  }

  function choose(chosen?: File) {
    latest.current = chosen
    setFile(chosen)
    setPreview(undefined)
    setResult(undefined)
    setError('')
    setBusy(false)
    if (chosen) run(() => api.batchPreview(chosen), setPreview, chosen)
  }

  return (
    <Card title="Batch prediction from CSV">
      <p className="mb-2 text-sm text-slate-600">
        One student per row. Do not include names or other identifying details; use a code in the optional “reference” column. Batch results are not saved.
      </p>
      <p className="mb-3 text-sm"><button className={link} onClick={() => download('edupredict-template.csv', TEMPLATE)}>Download template</button></p>
      <label className="block text-sm font-medium">
        CSV file
        <input type="file" accept=".csv,text/csv" className="mt-1 block w-full" onChange={(e) => choose(e.target.files?.[0])} />
      </label>
      {busy && <p role="status" className="mt-3">Working…</p>}
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}

      {preview && !result && (
        <div className="mt-3">
          <p>{preview.total} students found, {preview.valid_count} ready to predict.</p>
          {preview.ignored_columns.length > 0 && <p className="text-sm">Ignored columns: {preview.ignored_columns.join(', ')}</p>}
          <Invalid rows={preview.invalid} />
          {preview.valid.length > 0 && (
            <div className="my-3 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <caption className="text-left text-slate-600">First {preview.valid.length} valid rows</caption>
                <thead><tr className="border-b"><th className="p-1">Row</th>{FEATURES.map((f) => <th key={f} className="p-1">{words(f)}</th>)}</tr></thead>
                <tbody>
                  {preview.valid.map((r) => (
                    <tr key={r.row} className="border-b border-slate-100">
                      <td className="p-1">{r.row}</td>{FEATURES.map((f) => <td key={f} className="p-1">{r.inputs[f] ?? 'unknown'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button className={button} disabled={busy || preview.valid_count === 0}
            onClick={() => file && run(() => api.batchPredict(file), setResult, file)}>
            Predict {preview.valid_count} students
          </button>
        </div>
      )}

      {result && (
        <div className="mt-3">
          <h3 className="mb-2 font-semibold">{result.results.length} predictions from model #{result.model_id}</h3>
          {Object.entries(result.summary).map(([name, count]) => (
            <Bar key={name} label={name} share={count / (result.results.length || 1)} text={String(count)} />
          ))}
          <Invalid rows={result.invalid} />
          <button className={button} onClick={() => download('edupredict-predictions.csv', resultsCsv(result))}>Export results (CSV)</button>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full whitespace-nowrap text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
              <thead><tr className="border-b"><th className="p-1">Row</th><th>Reference</th><th>Predicted category</th><th>Probability</th></tr></thead>
              <tbody>
                {result.results.slice(0, 200).map((r) => (
                  <tr key={r.row} className="border-b border-slate-100">
                    <td className="p-1">{r.row}</td><td>{r.reference}</td><td>{r.predicted_category}</td>
                    <td>{percent(r.probabilities[r.predicted_category])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.results.length > 200 && <p className="text-sm text-slate-600">Showing the first 200. The export has all of them.</p>}
          <p className="mt-2 text-sm text-slate-600">These are model estimates, not actual results or decisions.</p>
        </div>
      )}
    </Card>
  )
}
