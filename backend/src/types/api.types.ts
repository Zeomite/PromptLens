import { z } from 'zod'

export const UuidParamSchema = z.object({
  id: z.string().uuid(),
})
export type UuidParams = z.infer<typeof UuidParamSchema>

export const CaseParamsSchema = z.object({
  id: z.string().uuid(),
  caseId: z.string().uuid(),
})
export type CaseParams = z.infer<typeof CaseParamsSchema>

export const CreatePromptSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
})
export type CreatePromptBody = z.infer<typeof CreatePromptSchema>

export const UpdatePromptSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
})
export type UpdatePromptBody = z.infer<typeof UpdatePromptSchema>

export const CreateVersionSchema = z.object({
  system_prompt: z.string().min(1),
  user_prompt_template: z.string().min(1).includes('{{input}}', {
    message: 'user_prompt_template must contain {{input}} placeholder',
  }),
  provider: z.string().min(1),
  model: z.string().min(1),
  diff_note: z.string().max(500).optional(),
})
export type CreateVersionBody = z.infer<typeof CreateVersionSchema>

export const CreateTestSetSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
})
export type CreateTestSetBody = z.infer<typeof CreateTestSetSchema>

export const CreateTestCaseSchema = z.object({
  input: z.string().min(1),
  expected_output: z.string().min(1),
})
export type CreateTestCaseBody = z.infer<typeof CreateTestCaseSchema>

export const CreateEvalRunSchema = z.object({
  prompt_version_id: z.string().uuid(),
  test_set_id: z.string().uuid(),
  judge_provider: z.string().min(1),
  judge_model: z.string().min(1),
})
export type CreateEvalRunBody = z.infer<typeof CreateEvalRunSchema>

export const ImprovePromptSchema = z.object({
  system_prompt: z.string().min(1),
  user_prompt_template: z.string().min(1).includes('{{input}}', {
    message: 'user_prompt_template must contain {{input}} placeholder',
  }),
  test_set_id: z.string().uuid(),
  generator_provider: z.string().min(1),
  generator_model: z.string().min(1),
  judge_provider: z.string().min(1),
  judge_model: z.string().min(1),
  max_iterations: z.coerce.number().int().min(1).max(8).default(3),
})
export type ImprovePromptBody = z.infer<typeof ImprovePromptSchema>

export const CompareVersionsSchema = z.object({
  v1: z.coerce.number().int().positive(),
  v2: z.coerce.number().int().positive(),
})
export type CompareVersionsQuery = z.infer<typeof CompareVersionsSchema>

export interface ErrorResponse {
  error: unknown
}

export interface AuthUserResponse {
  id: string
  email: string
  name: string | null
  avatar_url: string | null
}
