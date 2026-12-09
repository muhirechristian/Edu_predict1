import { useState } from 'react'

export const CLASS_COLOURS: Record<string, string> = { 'At-Risk': '#f59e0b', Developing: '#3b82f6', Proficient: '#10b981' }

/** A ring chart. Point at or focus a category to read it in the middle. */
export function Donut({ values }: { values: Record<string, number> }) {
  const [active, setActive] = useState<string>()
  const total = Object.values(values).reduce((a, b) => a + b, 0) || 1
  let used = 0
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 42 42" className="h-44 w-44" role="img" aria-label="Share of students in each category">
        {Object.entries(values).map(([name, count]) => {
          const share = (count / total) * 100
          const offset = 25 - used
          used += share
          return (
            <circle key={name} cx="21" cy="21" r="15.915" fill="none" stroke={CLASS_COLOURS[name]}
              strokeWidth={active === name ? 7 : 5} strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={offset}
              className="cursor-pointer transition-all" onMouseEnter={() => setActive(name)} onMouseLeave={() => setActive(undefined)} />
          )
        })}
        <text x="21" y="21" textAnchor="middle" className="fill-slate-900 text-[6px] font-bold">{active ? values[active] : total}</text>
        <text x="21" y="26" textAnchor="middle" className="fill-slate-600 text-[3px]">{active ?? 'students'}</text>
      </svg>
      <ul className="grid gap-1 text-sm">
        {Object.entries(values).map(([name, count]) => (
          <li key={name}>
            <button className="flex items-center gap-2 rounded px-2 py-1 hover:bg-slate-100" onFocus={() => setActive(name)}
              onBlur={() => setActive(undefined)} onMouseEnter={() => setActive(name)} onMouseLeave={() => setActive(undefined)}>
              <span className="h-3 w-3 rounded-full" style={{ background: CLASS_COLOURS[name] }} />
              {name}: {count} ({((count / total) * 100).toFixed(1)}%)
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rise rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight break-words">{value}</p>
      {note && <p className="text-xs text-slate-600">{note}</p>}
    </div>
  )
}
