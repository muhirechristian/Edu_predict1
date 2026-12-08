import { useEffect, useState } from 'react'
import Banner from './Banner'
import Analytics from './pages/Analytics'
import Datasets from './pages/Datasets'
import Documentation from './pages/Documentation'
import Explain from './pages/Explain'
import Fairness from './pages/Fairness'
import Models from './pages/Models'
import Overview from './pages/Overview'
import Predict from './pages/Predict'
import Reports from './pages/Reports'

const PAGES = [
  { id: 'overview', label: 'Overview', Page: Overview },
  { id: 'datasets', label: 'Datasets', Page: Datasets },
  { id: 'analytics', label: 'Analytics', Page: Analytics },
  { id: 'predict', label: 'Prediction Studio', Page: Predict },
  { id: 'models', label: 'Model Benchmarks', Page: Models },
  { id: 'explain', label: 'Explainable AI', Page: Explain },
  { id: 'fairness', label: 'Fairness Analysis', Page: Fairness },
  { id: 'reports', label: 'Reports & Exports', Page: Reports },
  { id: 'docs', label: 'Documentation', Page: Documentation },
]

export default function App() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const update = () => setHash(location.hash)
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  const current = PAGES.find((p) => `#${p.id}` === hash) ?? PAGES[0]

  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">EduPredict Rwanda</h1>
        <nav aria-label="Main" className="mt-3 flex flex-wrap gap-2">
          {PAGES.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={p === current ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 font-medium ${p === current ? 'bg-emerald-700 text-white' : 'bg-white hover:bg-slate-100'}`}>
              {p.label}
            </a>
          ))}
        </nav>
      </header>
      <Banner page={current.id} />
      <main><current.Page /></main>
    </div>
  )
}
