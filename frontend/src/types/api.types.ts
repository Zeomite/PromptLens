export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
}

export interface Prompt {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  latest_version_number: number | null;
  latest_provider: string | null;
  latest_model: string | null;
}

export interface PromptVersion {
  id: string;
  prompt_id: string;
  version_number: number;
  system_prompt: string;
  user_prompt_template: string;
  provider: string;
  model: string;
  diff_from_previous: string | null;
  created_at: string;
  average_accuracy?: number | null;
  average_relevance?: number | null;
  average_instruction_following?: number | null;
  pass_rate?: number | null;
}

export interface PromptWithVersions extends Prompt {
  versions: PromptVersion[];
}

export interface TestSet {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface TestCase {
  id: string;
  test_set_id: string;
  input: string;
  expected_output: string;
  created_at: string;
}

export type EvalStatus = "pending" | "running" | "completed" | "failed";

export interface EvalRun {
  id: string;
  prompt_version_id: string;
  test_set_id: string;
  judge_provider: string;
  judge_model: string;
  status: EvalStatus;
  created_at: string;
  completed_at: string | null;
}

export interface EvalRunWithSummary extends EvalRun {
  summary: {
    total_results: number;
    passed_results: number;
    pass_rate: number | null;
    average_accuracy: number | null;
    average_relevance: number | null;
    average_instruction_following: number | null;
  };
}

export interface EvalResult {
  id: string;
  eval_run_id: string;
  test_case_id: string;
  actual_output: string;
  accuracy_score: number | null;
  relevance_score: number | null;
  instruction_following_score: number | null;
  judge_reasoning: string | null;
  passed: boolean;
  created_at: string;
}

export interface Provider {
  name: string;
  models: string[];
}

export interface CompareVersionsResponse {
  v1: PromptVersion;
  v2: PromptVersion;
  diff: string;
}

export type JudgmentResult =
  | {
      success: true;
      scores: {
        accuracy: number;
        relevance: number;
        instruction_following: number;
        reasoning: string;
      };
      passed: boolean;
    }
  | {
      success: false;
      parseError: string;
      passed: false;
    };

export interface ImprovementIteration {
  iteration: number;
  prompt: {
    system_prompt: string;
    user_prompt_template: string;
  };
  case_results: Array<{
    test_case_id: string | null;
    case_number: number;
    input: string;
    expected_output: string;
    actual_output: string;
    judgment: JudgmentResult;
  }>;
  passed: boolean;
  average_scores: {
    accuracy: number | null;
    relevance: number | null;
    instruction_following: number | null;
  };
  improvement_reasoning: string | null;
  accepted: boolean;
  acceptance_reason: string | null;
  regressed_case_numbers: number[];
}

export interface PromptSizeSummary {
  system_prompt_tokens: number;
  user_prompt_template_tokens: number;
  total_tokens: number;
  total_chars: number;
}

export interface TokenOptimizationSummary {
  original: PromptSizeSummary;
  passing: PromptSizeSummary | null;
  compressed: PromptSizeSummary | null;
  final: PromptSizeSummary;
  compression_attempted: boolean;
  accepted: boolean;
  tokens_saved: number;
  percent_saved: number;
}

export interface ImprovePromptResponse {
  status: "passed" | "max_iterations" | "failed";
  final_prompt: {
    system_prompt: string;
    user_prompt_template: string;
  };
  iterations: ImprovementIteration[];
  compression_attempt: ImprovementIteration | null;
  token_optimization: TokenOptimizationSummary;
  failure_reason: string | null;
}

export type ImprovePromptProgressEvent =
  | {
      type: "iteration_started";
      iteration: number;
      prompt: {
        system_prompt: string;
        user_prompt_template: string;
      };
    }
  | {
      type: "iteration_completed";
      iteration: ImprovementIteration;
    }
  | {
      type: "prompt_improved";
      iteration: number;
      prompt: {
        system_prompt: string;
        user_prompt_template: string;
      };
      reasoning: string;
    }
  | {
      type: "optimizer_json_retry";
      iteration: number;
      attempt: number;
      max_attempts: number;
      parse_error: string;
      raw_response_preview: string;
    }
  | {
      type: "compression_started";
      prompt: {
        system_prompt: string;
        user_prompt_template: string;
      };
    }
  | {
      type: "compression_completed";
      accepted: boolean;
      iteration: ImprovementIteration | null;
      prompt: {
        system_prompt: string;
        user_prompt_template: string;
      };
    };
