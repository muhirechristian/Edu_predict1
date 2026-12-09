// Every call to the backend goes through this file.
export interface Dataset {
  dataset_id: string
  name: string
  synthetic: boolean
  provenance: string
  rows: number
  features: string[]
  missing_values: Record<string, number>
  duplicate_rows: number
  class_distribution: Record<string, number>
}

export interface Metrics {
  tuned?: boolean
  chosen_settings?: Record<string, number>
  calibration?: {
    brier_score: number
    at_risk_bins: { from: number; to: number; students: number; predicted: number; actual: number }[]
  }
  cv_macro_f1_mean: number
  cv_macro_f1_std: number
  test_accuracy: number
  test_precision_macro: number
  test_recall_macro: number
  test_f1_macro: number
  test_f1_weighted: number
  test_roc_auc_ovr: number
  confusion_matrix: { labels: string[]; rows_are_actual: number[][] }
  train_rows: number
  test_rows: number
  train_seconds: number
  predict_seconds: number
}

export interface Model {
  id: number
  algorithm: string
  dataset_id: string
  trained_at: string
  seed: number
  metrics: Metrics
  is_active: boolean
}

export interface Student {
  attendance_rate: number | null
  study_hours_per_week: number | null
  assignment_completion: number | null
  previous_term_score: number
  continuous_assessment_score: number
  distance_to_school_km: number
  has_textbooks: string
  school_location: string
}

export interface Prediction {
  id: number
  model_id: number
  predicted_category: string
  probabilities: Record<string, number>
}

export interface SavedPrediction extends Prediction {
  created_at: string
}

export interface Contribution {
  feature: string
  value: number | string | null
  contribution: number
}

export interface LocalExplanation {
  category: string
  base_probability: number
  probability: number
  contributions: Contribution[]
}

export interface GlobalExplanation {
  model_id: number
  algorithm: string
  students: number
  importance: { feature: string; mean_abs_shap: number }[]
  dependence: Record<string, [number, number][]>
}

export interface Rate {
  value: number | null
  count: number
  out_of: number
  low: number | null
  high: number | null
}

type MetricName = 'accuracy' | 'precision' | 'recall' | 'false_positive_rate' | 'false_negative_rate'

export interface FairnessReport {
  model_id: number
  algorithm: string
  test_students: number
  small_sample_threshold: number
  missing_attributes: string[]
  attributes: {
    attribute: string
    used_by_model: boolean
    groups: Record<string, { students: number; small_sample: boolean } & Record<MetricName, Rate>>
    gaps: Record<MetricName, number | null>
  }[]
}

export interface InvalidRow {
  row: number
  reference: string
  errors: string[]
}

export interface ValidRow {
  row: number
  reference: string
  inputs: Student
}

export interface BatchPreview {
  total: number
  valid_count: number
  valid: ValidRow[]
  invalid: InvalidRow[]
  ignored_columns: string[]
}

export interface BatchResult {
  model_id: number
  total: number
  results: (ValidRow & { predicted_category: string; probabilities: Record<string, number> })[]
  invalid: InvalidRow[]
  ignored_columns: string[]
  summary: Record<string, number>
}

const upload = (file: File): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: file })

export const REPORT_TYPES: Record<string, string> = {
  executive: 'Executive Summary',
  dataset: 'Dataset Analysis',
  eda: 'Exploratory Data Analysis',
  evaluation: 'Machine-Learning Evaluation',
  comparison: 'Model Comparison',
  prediction: 'Student Prediction',
  explainability: 'Explainable AI',
  fairness: 'Fairness Analysis',
  complete: 'Complete Research Report',
}

export interface Report {
  type: string
  title: string
  generated_at: string
  notice: string
  version: string
  sections: {
    heading: string
    paragraphs: string[]
    tables: { title: string; columns: string[]; rows: (string | number)[][] }[]
    charts: { id: string; title: string; caption: string }[]
  }[]
}

export interface ExportRecord {
  id: number
  created_at: string
  file_name: string
}

export interface DatasetEntry {
  id: string
  name: string
  provenance: string
  synthetic: boolean
  rows: number
  uploaded_at: string | null
  is_active: boolean
}

export interface DatasetUpload {
  name: string
  provenance: string
  synthetic: boolean
  authorised: boolean
  skip_invalid: boolean
  csv: string
}

export interface DatasetPreview {
  total_rows: number
  valid_rows: number
  columns: { name: string; type: string; missing: number }[]
  duplicate_rows: number
  class_distribution: Record<string, number>
  ignored_columns: string[]
  invalid_count: number
  invalid: { row: number; errors: string[] }[]
  problems: string[]
  preview: Record<string, string | number | null>[]
}

const json = (body: unknown): RequestInit =>
  ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, init)
  } catch {
    throw new Error('Cannot reach the server. Is the backend running?')
  }
  if (response.ok) return response
  if (response.status === 401 && path !== '/login') dispatchEvent(new Event('auth-required'))

  const body = await response.json().catch(() => null)
  const detail = body?.detail
  if (typeof detail === 'string') throw new Error(detail)
  if (Array.isArray(detail)) {
    throw new Error(detail.map((d) => `${words(String(d.loc?.at(-1)))}: ${d.msg}`).join('. '))
  }
  throw new Error(response.status >= 502 && response.status <= 504
    ? 'The backend is not responding. If it has just started, wait a few seconds and try again.'
    : `The server returned an error (${response.status}).`)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await send(path, init)).json() as Promise<T>
}

export const api = {
  datasets: () => request<DatasetEntry[]>('/datasets'),
  datasetPreview: (upload: DatasetUpload) => request<DatasetPreview>('/datasets/preview', json(upload)),
  addDataset: (upload: DatasetUpload) => request<{ id: string; rows: number }>('/datasets', json(upload)),
  activateDataset: (id: string) => request<unknown>(`/datasets/${id}/activate`, { method: 'POST' }),
  deleteDataset: (id: string) => request<unknown>(`/datasets/${id}`, { method: 'DELETE' }),
  reportPreview: (kind: string, query: string) => request<Report>(`/reports/${kind}/preview${query}`),
  reportHistory: () => request<ExportRecord[]>('/report-history'),
  reportExport: async (kind: string, query: string, format: string) => {
    const joiner = query ? '&' : '?'
    const response = await send(`/reports/${kind}/export${query}${joiner}format=${format}`, { method: 'POST' })
    const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1]
    return { name: name ?? `edupredict-${kind}.${format}`, blob: await response.blob() }
  },
  dataset: () => request<Dataset>('/dataset'),
  models: () => request<Model[]>('/models'),
  predictions: () => request<SavedPrediction[]>('/predictions?limit=10'),
  explanation: (id: number) => request<LocalExplanation>(`/predictions/${id}/explanation`),
  globalExplanation: () => request<GlobalExplanation>('/explain/global'),
  fairness: () => request<FairnessReport>('/fairness'),
  batchPreview: (file: File) => request<BatchPreview>('/batch/preview', upload(file)),
  batchPredict: (file: File) => request<BatchResult>('/batch/predict', upload(file)),
  train: (tune = false) => request<unknown>(`/train?tune=${tune}`, { method: 'POST' }),
  session: () => request<{ login_required: boolean; signed_in: boolean }>('/session'),
  login: (password: string) => request<unknown>('/login', json({ password })),
  logout: () => request<unknown>('/logout', { method: 'POST' }),
  whatIf: (student: Student) => request<Prediction>('/whatif', json(student)),
  activate: (id: number) => request<unknown>(`/models/${id}/activate`, { method: 'POST' }),
  predict: (student: Student) =>
    request<Prediction>('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student),
    }),
}

export function words(name: string): string {
  const text = name.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
