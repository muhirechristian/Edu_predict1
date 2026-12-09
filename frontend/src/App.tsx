import { BarChart3, BookOpen, Crosshair, Database, FileText, LayoutDashboard, LogOut, Moon, Scale, ScanSearch, Sun, Trophy, type LucideIcon } from 'lucide-react'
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

const PAGES: { id: string; label: string; Icon: LucideIcon; Page: () => React.JSX.Element }[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard, Page: Overview },
  { id: 'datasets', label: 'Datasets', Icon: Database, Page: Datasets },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3, Page: Analytics },
  { id: 'predict', label: 'Prediction Studio', Icon: Crosshair, Page: Predict },
  { id: 'models', label: 'Model Benchmarks', Icon: Trophy, Page: Models },
  { id: 'explain', label: 'Explainable AI', Icon: ScanSearch, Page: Explain },
  { id: 'fairness', label: 'Fairness Analysis', Icon: Scale, Page: Fairness },
  { id: 'reports', label: 'Reports & Exports', Icon: FileText, Page: Reports },
  { id: 'docs', label: 'Documentation', Icon: BookOpen, Page: Documentation },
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
  const quiet = 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900'

  return (
    <div className="mx-auto max-w-7xl md:flex">
      <aside className="border-slate-200 bg-white/80 backdrop-blur md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r">
        <div className="p-4">
          <h1 className="text-lg font-semibold tracking-tight">EduPredict <span className="text-emerald-600">Rwanda</span></h1>
          <p className="text-xs text-slate-600">Explainable education analytics</p>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible">
          {PAGES.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={p === current ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${p === current ? 'bg-emerald-600/10 text-emerald-700 ring-1 ring-emerald-600/25' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
              <p.Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.75} />{p.label}
            </a>
          ))}
        </nav>
        <div className="flex gap-2 px-2 pb-2 md:mt-auto">
          <button className={quiet} onClick={() => setDark(!dark)}>{dark ? <Sun className="h-4 w-4" strokeWidth={1.75} /> : <Moon className="h-4 w-4" strokeWidth={1.75} />}{dark ? 'Light mode' : 'Dark mode'}</button>
          {session.login_required && <button className={quiet} onClick={() => { api.logout().then(check, check) }}><LogOut className="h-4 w-4" strokeWidth={1.75} />Sign out</button>}
        </div>
      </aside>
      <div className="min-w-0 flex-1 p-4 md:p-6">
        <h2 className="mb-4 text-2xl font-semibold tracking-tight">{current.label}</h2>
        <Banner page={current.id} />
        <main key={current.id} className="rise"><current.Page /></main>
      </div>
    </div>
  )
}
