import { useCallback, useEffect, useState } from 'react'
import Banner from './Banner'
import { api } from './api'
import Login from './Login'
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
  { id: 'overview', label: 'Overview', icon: '🏠', Page: Overview },
  { id: 'datasets', label: 'Datasets', icon: '🗂️', Page: Datasets },
  { id: 'analytics', label: 'Analytics', icon: '📊', Page: Analytics },
  { id: 'predict', label: 'Prediction Studio', icon: '🎯', Page: Predict },
  { id: 'models', label: 'Model Benchmarks', icon: '🏆', Page: Models },
  { id: 'explain', label: 'Explainable AI', icon: '🔍', Page: Explain },
  { id: 'fairness', label: 'Fairness Analysis', icon: '⚖️', Page: Fairness },
  { id: 'reports', label: 'Reports & Exports', icon: '📄', Page: Reports },
  { id: 'docs', label: 'Documentation', icon: '📘', Page: Documentation },
]

function storedTheme() {
  try { return localStorage.getItem('theme') === 'dark' } catch { return false }
}

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [dark, setDark] = useState(storedTheme)
  const [session, setSession] = useState({ login_required: false, signed_in: true })

  useEffect(() => {
    const update = () => setHash(location.hash)
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch { /* private browsing */ }
  }, [dark])

  // If the server cannot be reached, the pages themselves report it.
  const check = useCallback(() => { api.session().then((s) => { if (typeof s?.signed_in === 'boolean') setSession(s) }, () => {}) }, [])
  useEffect(() => {
    check()
    addEventListener('auth-required', check)
    return () => removeEventListener('auth-required', check)
  }, [check])

  if (!session.signed_in) return <Login done={check} />
  const current = PAGES.find((p) => `#${p.id}` === hash) ?? PAGES[0]
  const quiet = 'rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100'

  return (
    <div className="mx-auto max-w-7xl md:flex">
      <aside className="border-slate-200 bg-white md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r">
        <div className="p-4">
          <h1 className="bg-gradient-to-r from-emerald-500 to-sky-500 bg-clip-text text-xl font-extrabold text-transparent">EduPredict Rwanda</h1>
          <p className="text-xs text-slate-600">Explainable education analytics</p>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible">
          {PAGES.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={p === current ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${p === current ? 'bg-emerald-700 text-white shadow' : 'hover:bg-slate-100'}`}>
              <span aria-hidden="true">{p.icon}</span>{p.label}
            </a>
          ))}
        </nav>
        <div className="flex gap-2 px-2 pb-2 md:mt-auto">
          <button className={quiet} onClick={() => setDark(!dark)}>{dark ? '☀️ Light mode' : '🌙 Dark mode'}</button>
          {session.login_required && <button className={quiet} onClick={() => { api.logout().then(check, check) }}>Sign out</button>}
        </div>
      </aside>
      <div className="min-w-0 flex-1 p-4 md:p-6">
        <h2 className="mb-3 text-2xl font-bold">{current.label}</h2>
        <Banner page={current.id} />
        <main key={current.id} className="rise"><current.Page /></main>
      </div>
    </div>
  )
}
