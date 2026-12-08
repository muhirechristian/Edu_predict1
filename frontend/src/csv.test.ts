import { expect, test } from 'vitest'
import { cell, resultsCsv } from './csv'

test('cells are quoted and formulas are neutralised', () => {
  expect(cell('=1+1')).toBe("'=1+1")
  expect(cell('a,"b"')).toBe('"a,""b"""')
  expect(cell(null)).toBe('')
  expect(cell(-2)).toBe('-2')
})

test('the export keeps invalid rows, in file order', () => {
  const inputs = { attendance_rate: null, study_hours_per_week: 1, assignment_completion: 1, previous_term_score: 1,
    continuous_assessment_score: 1, distance_to_school_km: 1, has_textbooks: 'no', school_location: 'rural' }
  const lines = resultsCsv({
    model_id: 3, total: 2, ignored_columns: [], summary: {},
    results: [{ row: 2, reference: 'B', inputs, predicted_category: 'At-Risk', probabilities: { 'At-Risk': 1 } }],
    invalid: [{ row: 1, reference: 'A', errors: ['bad value'] }],
  }).split('\r\n')
  expect(lines).toHaveLength(3)
  expect(lines[1]).toContain('bad value')
  expect(lines[2]).toContain('At-Risk')
  expect(lines.every((l) => l.split(',').length === lines[0].split(',').length)).toBe(true)
})
