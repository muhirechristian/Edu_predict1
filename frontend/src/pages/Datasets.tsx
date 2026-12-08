import { useState, type FormEvent } from 'react'
import { api, words, type DatasetPreview, type DatasetUpload } from '../api'
import { button, Card, ErrorNote, Loading, useLoad } from '../ui'

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2'

export default function Datasets() {
  const list = useLoad(api.datasets)
  const [upload, setUpload] = useState<DatasetUpload>()
  const [preview, setPreview] = useState<DatasetPreview>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run(async () => {
      const file = form.get('file') as File
      const next: DatasetUpload = {
        name: String(form.get('name')),
        provenance: String(form.get('provenance')),
        synthetic: form.get('synthetic') === 'on',
        authorised: form.get('authorised') === 'on',
        skip_invalid: false,
        csv: await file.text(),
      }
      setPreview(await api.datasetPreview(next))
      setUpload(next)
    })
  }

  const clear = () => { setPreview(undefined); setUpload(undefined) }

  return (
    <div className="grid gap-4">
      {error && <ErrorNote message={error} />}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{message}</p>}
      <Card title="Datasets">
        <p className="mb-3 text-sm text-slate-600">
          The selected dataset is used by Overview, Analytics and the next training. The model in use does not change until you train and choose another.
        </p>
        {list.error ? <ErrorNote message={list.error} retry={list.reload} /> : !list.data ? <Loading /> : (
          <ul>
            {list.data.map((d) => (
              <li key={d.id} className="border-b border-slate-100 py-3">
                <p className="font-semibold">{d.name} {d.is_active && <span className="rounded bg-emerald-100 px-2 text-sm">Selected</span>}</p>
                <p className="text-sm">{d.rows} students, {d.synthetic ? 'synthetic' : 'stated as real data'}</p>
                <p className="break-words text-sm text-slate-600">{d.provenance}</p>
                {!d.is_active && (
                  <button className="mr-4 text-sm font-semibold underline" disabled={busy}
                    onClick={() => run(async () => { await api.activateDataset(d.id); list.reload() })}>Select</button>
                )}
                {d.uploaded_at && !d.is_active && (
                  <button className="text-sm font-semibold text-red-700 underline" disabled={busy}
                    onClick={() => {
                      if (!confirm(`Permanently delete "${d.name}"? Models trained on it can no longer be explained or checked.`)) return
                      run(async () => { await api.deleteDataset(d.id); list.reload() })
                    }}>Delete</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Upload a dataset">
        <p className="mb-2 text-sm text-slate-600">
          Required columns: the 8 features and performance_category (At-Risk, Developing or Proficient). gender is optional and used only for fairness checks. Remove names and identifiers first; other columns are not stored. This app has no login, so do not upload sensitive student records.
        </p>
        <a href="/api/datasets/example.csv" className="text-sm font-semibold underline">Download a synthetic example</a>
        <form onSubmit={check} onChange={clear} className="mt-3 grid gap-3 text-sm font-medium">
          <label>Name<input name="name" required minLength={3} maxLength={80} className={field} /></label>
          <label>Provenance: where the data came from and who allowed its use
            <textarea name="provenance" required minLength={10} maxLength={500} rows={3} className={field} />
          </label>
          <label>CSV file<input name="file" type="file" accept=".csv,text/csv" required className="mt-1 block w-full" /></label>
          <label><input name="synthetic" type="checkbox" className="mr-2" />This data is synthetic (made up)</label>
          <label><input name="authorised" type="checkbox" required className="mr-2" />I am allowed to use this data and it contains no names or identifiers</label>
          <button className={button} disabled={busy}>{busy ? 'Working…' : 'Check file'}</button>
        </form>

        {preview && upload && (
          <div className="mt-4 text-sm">
            <h3 className="text-base font-semibold">{preview.valid_rows} of {preview.total_rows} rows are valid</h3>
            <p>{preview.duplicate_rows} duplicate rows (training removes duplicates).</p>
            <p>{Object.entries(preview.class_distribution).map(([c, n]) => `${c}: ${n}`).join(', ')}</p>
            {preview.ignored_columns.length > 0 && <p>Will not be stored: {preview.ignored_columns.join(', ')}</p>}
            <ul className="my-2">
              {preview.columns.map((c) => <li key={c.name}>{words(c.name)}: {c.type}, {c.missing} missing</li>)}
            </ul>
            {preview.problems.map((p) => <p key={p} className="font-semibold text-red-700">{p}</p>)}
            {preview.invalid_count > 0 && (
              <div className="my-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <strong>{preview.invalid_count} invalid rows{preview.invalid_count > preview.invalid.length && ' (first 50 shown)'}:</strong>
                <ul className="max-h-40 overflow-auto">{preview.invalid.map((r) => <li key={r.row}>Row {r.row}: {r.errors.join('; ')}</li>)}</ul>
              </div>
            )}
            {preview.preview.length > 0 && (
              <div className="my-2 overflow-x-auto">
                <table className="whitespace-nowrap text-left [&_td]:pr-3 [&_th]:pr-3">
                  <caption className="text-left font-semibold">First valid rows</caption>
                  <thead><tr>{preview.columns.map((c) => <th key={c.name}>{words(c.name)}</th>)}</tr></thead>
                  <tbody>{preview.preview.map((r, i) => <tr key={i}>{preview.columns.map((c) => <td key={c.name}>{r[c.name] ?? 'unknown'}</td>)}</tr>)}</tbody>
                </table>
              </div>
            )}
            {preview.problems.length === 0 && (
              <button className={button} disabled={busy}
                onClick={() => run(async () => {
                  const saved = await api.addDataset({ ...upload, skip_invalid: true })
                  clear()
                  list.reload()
                  setMessage(`Saved ${saved.rows} students. Select the dataset to use it.`)
                })}>
                {preview.invalid_count ? `Save ${preview.valid_rows} valid rows, leave out ${preview.invalid_count}` : 'Save dataset'}
              </button>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
