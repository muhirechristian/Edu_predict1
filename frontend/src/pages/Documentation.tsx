import { useState } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { Card } from '../ui'

// The same files you read on GitHub, so the two cannot drift apart.
const files = import.meta.glob('../../../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const PAGES = [
  ['methodology.md', 'Problem and methodology'],
  ['architecture.md', 'Architecture, API and deployment'],
  ['phase1-explained.md', 'Data, model and API'],
  ['frontend-explained.md', 'The frontend'],
  ['datasets-explained.md', 'Datasets and analytics'],
  ['batch-explained.md', 'Batch prediction'],
  ['shap-fairness-explained.md', 'SHAP and fairness'],
  ['reports-explained.md', 'Reports'],
]

const style = '[&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_p]:my-2 '
  + '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 '
  + '[&_code]:break-words [&_pre]:overflow-x-auto [&_pre]:bg-slate-100 [&_pre]:p-3 [&_td]:border [&_td]:border-slate-200 '
  + '[&_td]:p-2 [&_th]:border [&_th]:border-slate-200 [&_th]:p-2 [&_th]:text-left'

export default function Documentation() {
  const [page, setPage] = useState(PAGES[0][0])
  return (
    <Card title="Documentation">
      <label className="mb-4 block text-sm font-medium">
        Topic
        <select value={page} onChange={(e) => setPage(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
          {PAGES.map(([file, title]) => <option key={file} value={file}>{title}</option>)}
        </select>
      </label>
      <article className={style}>
        <Markdown remarkPlugins={[gfm]} components={{
          table: ({ children }) => <div className="table-wrap my-2"><table className="data w-full">{children}</table></div>,
          // Links between documents switch topic instead of leaving the app.
          a: ({ href = '', children }) => PAGES.some(([file]) => file === href)
            ? <button className="underline" onClick={() => setPage(href)}>{children}</button>
            : <a href={href} className="underline" target="_blank" rel="noreferrer">{children}</a>,
        }}>
          {files[`../../../docs/${page}`]}
        </Markdown>
      </article>
    </Card>
  )
}
