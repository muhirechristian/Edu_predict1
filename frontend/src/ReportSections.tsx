import type { Report } from './api'

export default function ReportSections({ report, query = '' }: { report: Report; query?: string }) {
  return report.sections.map((s) => (
    <section key={s.heading} className="mb-6">
      <h3 className="mb-2 mt-2 text-lg font-semibold tracking-tight">{s.heading}</h3>
      {s.paragraphs.map((p) => <p key={p} className="mb-2 text-sm">{p}</p>)}
      {s.tables.map((t) => (
        <div key={t.title} className="mb-4">
          <p className="mb-1 text-sm font-semibold">{t.title}</p>
          <div className="table-wrap">
            <table className="data w-full whitespace-nowrap">
              <thead><tr>{t.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{t.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="grid gap-4 lg:grid-cols-2">
      {s.charts.map((c) => {
        // "v" stops the browser reusing a picture drawn from an earlier dataset or model.
        const params = new URLSearchParams(query)
        params.set('v', `${report.generated_at}-${report.version}`)
        const src = `/api/reports/${report.type}/charts/${c.id}.png?${params}`
        return (
          <figure key={c.id} className="mb-4">
            <img src={src} alt={`${c.title}. ${c.caption}`} loading="lazy" className="w-full rounded-lg border border-slate-200 bg-white" />
            <figcaption className="text-sm text-slate-600">{c.caption}</figcaption>
            <a href={src} download={`edupredict-${c.id}.png`} className="text-sm font-semibold underline">Download PNG</a>
          </figure>
        )
      })}
      </div>
    </section>
  ))
}
