import type { EvalAggregateRow } from '../types/db.types.js'

export interface EvalScoreSummary {
  total_results: number
  passed_results: number
  pass_rate: number | null
  average_accuracy: number | null
  average_relevance: number | null
  average_instruction_following: number | null
}

function toNumberOrNull(value: number | string | null): number | null {
  if (value === null) {
    return null
  }

  return typeof value === 'number' ? value : Number(value)
}

export function summarizeEval(row: EvalAggregateRow): EvalScoreSummary {
  const totalResults = Number(row.total_results)
  const passedResults = Number(row.passed_results)

  return {
    total_results: totalResults,
    passed_results: passedResults,
    pass_rate: totalResults > 0 ? passedResults / totalResults : null,
    average_accuracy: toNumberOrNull(row.average_accuracy),
    average_relevance: toNumberOrNull(row.average_relevance),
    average_instruction_following: toNumberOrNull(row.average_instruction_following),
  }
}
