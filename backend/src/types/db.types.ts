export interface PromptRow {
  id: string
  user_id: string
  name: string
  description: string | null
  created_at: Date
}

export interface UserRow {
  id: string
  google_sub: string
  email: string
  name: string | null
  avatar_url: string | null
  created_at: Date
  updated_at: Date
}

export interface SessionRow {
  id: string
  user_id: string
  token_hash: string
  expires_at: Date
  created_at: Date
}

export interface PromptListRow extends PromptRow {
  latest_version_number: number | null
  latest_provider: string | null
  latest_model: string | null
}

export interface PromptVersionRow {
  id: string
  prompt_id: string
  version_number: number
  system_prompt: string
  user_prompt_template: string
  provider: string
  model: string
  diff_from_previous: string | null
  created_at: Date
}

export interface TestSetRow {
  id: string
  user_id: string
  name: string
  description: string | null
  created_at: Date
}

export interface TestCaseRow {
  id: string
  test_set_id: string
  input: string
  expected_output: string
  created_at: Date
}

export type EvalRunStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface EvalRunRow {
  id: string
  user_id: string
  prompt_version_id: string
  test_set_id: string
  judge_provider: string
  judge_model: string
  status: EvalRunStatus
  created_at: Date
  completed_at: Date | null
}

export interface EvalResultRow {
  id: string
  eval_run_id: string
  test_case_id: string
  actual_output: string
  accuracy_score: number | null
  relevance_score: number | null
  instruction_following_score: number | null
  judge_reasoning: string | null
  passed: boolean
  created_at: Date
}

export interface VersionScoreRow extends PromptVersionRow {
  average_accuracy: number | null
  average_relevance: number | null
  average_instruction_following: number | null
  pass_rate: number | null
}

export interface EvalAggregateRow extends EvalRunRow {
  total_results: number
  passed_results: number
  average_accuracy: number | null
  average_relevance: number | null
  average_instruction_following: number | null
}
