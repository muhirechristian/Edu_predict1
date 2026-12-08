import type { Report } from './api'

export default function ReportSections({ report, query = '' }: { report: Report; query?: string }) {
  return report.sections.map((s) => (
    <section key={s.heading} className="mb-6">
      <h3 className="mb-2 text-lg font-semibold">{s.heading}</h3>
      {s.paragraphs.map((p) => <p key={p} className="mb-2 text-sm">{p}</p>)}
      {s.tables.map((t) => (
        <div key={t.title} className="mb-3 overflow-x-auto">
          <table className="whitespace-nowrap text-left text-sm">
            <caption className="py-1 text-left font-semibold">{t.title}</caption>
            <thead><tr>{t.columns.map((c) => <th key={c} className="border border-slate-200 p-2">{c}</th>)}</tr></thead>
            <tbody>{t.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className="border border-slate-200 p-2">{v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ))}
      {s.charts.map((c) => {
        // "v" stops the browser reusing a picture drawn from an earlier dataset or model.
        const params = new URLSearchParams(query)
        params.set('v', `${report.generated_at}-${report.version}`)
        const src = `/api/reports/${report.type}/charts/${c.id}.png?${params}`
        return (
          <figure key={c.id} className="mb-4">
            <img src={src} alt={`${c.title}. ${c.caption}`} loading="lazy" className="w-full max-w-2xl" />
            <figcaption className="text-sm text-slate-600">{c.caption}</figcaption>
            <a href={src} download={`edupredict-${c.id}.png`} className="text-sm font-semibold underline">Download PNG</a>
          </figure>
        )
      })}
    </section>
  ))
}
