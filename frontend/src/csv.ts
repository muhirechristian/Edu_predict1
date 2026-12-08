import type { BatchResult } from './api'

export const FEATURES = [
  'attendance_rate', 'study_hours_per_week', 'assignment_completion', 'previous_term_score',
  'continuous_assessment_score', 'distance_to_school_km', 'has_textbooks', 'school_location',
] as const

/** Quotes a cell, and stops spreadsheets running text such as "=1+1" as a formula. */
export function cell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function resultsCsv(result: BatchResult): string {
  const header = ['row', 'reference', ...FEATURES, 'predicted_category',
    'probability_at_risk', 'probability_developing', 'probability_proficient', 'model_id', 'errors']
  const rows = [
    ...result.results.map((r) => [r.row, r.reference, ...FEATURES.map((f) => r.inputs[f]), r.predicted_category,
      r.probabilities['At-Risk'], r.probabilities.Developing, r.probabilities.Proficient, result.model_id, '']),
    ...result.invalid.map((r) => [r.row, r.reference, ...FEATURES.map(() => ''), '', '', '', '', '', r.errors.join('; ')]),
  ].sort((a, b) => Number(a[0]) - Number(b[0]))
  return [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}

export const TEMPLATE = `reference,${FEATURES.join(',')}\r\nEXAMPLE-1,90,12,80,65,68,2,yes,rural\r\nEXAMPLE-2,,,,42,45,7,no,rural\r\n`

export function download(name: string, content: string | Blob) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: 'text/csv;charset=utf-8' }) : content)
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
