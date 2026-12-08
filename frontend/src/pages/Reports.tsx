import { useState } from 'react'
import { api, REPORT_TYPES, type Report } from '../api'
import { download } from '../csv'
import ReportSections from '../ReportSections'
import { button, Card, ErrorNote, useLoad } from '../ui'

const FORMATS = ['pdf', 'xlsx', 'csv', 'json'] as const
const select = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2'

export default function Reports() {
  const [kind, setKind] = useState('executive')
  const [predictionId, setPredictionId] = useState('')
  const [report, setReport] = useState<Report>()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const predictions = useLoad(api.predictions)
  const history = useLoad(api.reportHistory)

  const query = kind === 'prediction' ? `?prediction_id=${predictionId}` : ''
  const ready = kind !== 'prediction' || predictionId !== ''

  function reset() {
    setReport(undefined)
    setMessage('')
    setError('')
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label)
    setMessage('')
    setError('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const generate = () => run('Generating preview…', async () => {
    setReport(undefined)
    setReport(await api.reportPreview(kind, query))
  })

  const save = (format: string) => run(`Preparing ${format.toUpperCase()}…`, async () => {
    const file = await api.reportExport(kind, query, format)
    download(file.name, file.blob)
    setMessage(`Downloaded ${file.name}`)
    history.reload()
  })

  return (
    <div className="grid gap-4">
      <Card title="Reports and exports">
        <label className="mb-3 block text-sm font-medium">
          Report type
          <select className={select} value={kind} disabled={!!busy} onChange={(e) => { setKind(e.target.value); reset() }}>
            {Object.entries(REPORT_TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        {kind === 'prediction' && (
          <label className="mb-3 block text-sm font-medium">
            Saved prediction (10 most recent)
            <select className={select} value={predictionId} disabled={!!busy} onChange={(e) => { setPredictionId(e.target.value); reset() }}>
              <option value="">Choose…</option>
              {predictions.data?.map((p) => <option key={p.id} value={p.id}>#{p.id}: {p.predicted_category}, {p.created_at}</option>)}
            </select>
            {predictions.error && <ErrorNote message={predictions.error} retry={predictions.reload} />}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={!ready || !!busy} onClick={generate}>Preview</button>
          {FORMATS.map((f) => (
            <button key={f} disabled={!ready || !!busy} onClick={() => save(f)}
              className="rounded-lg border border-emerald-700 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">
              Download {f.toUpperCase()}
            </button>
          ))}
        </div>
        {busy && <p role="status" className="mt-3">{busy}</p>}
        {message && <p role="status" className="mt-3 text-emerald-800">{message}</p>}
        {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      </Card>

      {report && (
        <Card title={report.title}>
          <p className="text-sm">Generated {report.generated_at}</p>
          <p className="mb-3 font-semibold">{report.notice}</p>
          <ReportSections report={report} query={query} />
        </Card>
      )}

      <Card title="Export history">
        {history.error ? <ErrorNote message={history.error} retry={history.reload} />
          : !history.data?.length ? <p className="text-slate-600">No exports yet.</p> : (
            <ul className="text-sm">
              {history.data.map((h) => <li key={h.id} className="break-all border-b border-slate-100 py-1">{h.created_at} UTC: {h.file_name}</li>)}
            </ul>
          )}
        <p className="mt-2 text-sm text-slate-600">Only the file name and time are recorded, not the file. Charts can be saved as PNG from the preview.</p>
      </Card>
    </div>
  )
}
