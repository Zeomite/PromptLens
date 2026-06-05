import { apiFetch } from "./client";
import type {
  AuthUser,
  CompareVersionsResponse,
  EvalResult,
  EvalRun,
  EvalRunWithSummary,
  ImprovePromptProgressEvent,
  ImprovePromptResponse,
  Prompt,
  PromptVersion,
  PromptWithVersions,
  Provider,
  TestCase,
  TestSet,
} from "@/types/api.types";
import { ApiError, BASE_URL } from "./client";

interface ImprovePromptBody {
  system_prompt: string;
  user_prompt_template: string;
  test_set_id: string;
  generator_provider: string;
  generator_model: string;
  judge_provider: string;
  judge_model: string;
  max_iterations: number;
}

type ImproveStreamMessage =
  | { type: "progress"; event: ImprovePromptProgressEvent }
  | { type: "done"; result: ImprovePromptResponse }
  | { type: "error"; error: string };

async function improvePromptStream(
  body: ImprovePromptBody,
  onProgress: (event: ImprovePromptProgressEvent) => void,
): Promise<ImprovePromptResponse> {
  const response = await fetch(`${BASE_URL}/improve-prompt/stream`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/x-ndjson",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new ApiError(text || `Request failed: ${response.status}`, response.status, text);
  }

  if (!response.body) {
    throw new ApiError("Streaming response body was empty", response.status, null);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ImprovePromptResponse | null = null;
  let doneReading = false;

  while (!doneReading) {
    const { value, done } = await reader.read();
    if (done) {
      doneReading = true;
      continue;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;

      const message = JSON.parse(line) as ImproveStreamMessage;
      if (message.type === "progress") {
        onProgress(message.event);
      } else if (message.type === "done") {
        result = message.result;
      } else {
        throw new ApiError(message.error, response.status, message);
      }
    }
  }

  if (buffer.trim()) {
    const message = JSON.parse(buffer) as ImproveStreamMessage;
    if (message.type === "done") {
      result = message.result;
    } else if (message.type === "progress") {
      onProgress(message.event);
    } else {
      throw new ApiError(message.error, response.status, message);
    }
  }

  if (!result) {
    throw new ApiError("Improve stream ended without a result", response.status, null);
  }

  return result;
}

export const api = {
  health: (): Promise<{ status: string; timestamp: string }> =>
    apiFetch<{ status: string; timestamp: string }>("/health"),

  // Auth
  me: (): Promise<AuthUser> => apiFetch<AuthUser>("/auth/me"),
  logout: (): Promise<void> => apiFetch<void>("/auth/logout", { method: "POST" }),
  googleLoginUrl: (): string => `${BASE_URL}/auth/google/start`,

  // Providers
  listProviders: (): Promise<Provider[]> => apiFetch<Provider[]>("/providers"),

  // Prompts
  listPrompts: (): Promise<Prompt[]> => apiFetch<Prompt[]>("/prompts"),
  getPrompt: (id: string): Promise<PromptWithVersions> =>
    apiFetch<PromptWithVersions>(`/prompts/${id}`),
  createPrompt: (body: { name: string; description?: string }): Promise<Prompt> =>
    apiFetch<Prompt>("/prompts", { method: "POST", json: body }),
  updatePrompt: (
    id: string,
    body: { name?: string; description?: string | null },
  ): Promise<Prompt> => apiFetch<Prompt>(`/prompts/${id}`, { method: "PATCH", json: body }),

  // Versions
  listVersions: (promptId: string): Promise<PromptVersion[]> =>
    apiFetch<PromptVersion[]>(`/prompts/${promptId}/versions`),
  createVersion: (
    promptId: string,
    body: {
      system_prompt: string;
      user_prompt_template: string;
      provider: string;
      model: string;
      diff_note?: string;
    },
  ): Promise<PromptVersion> =>
    apiFetch<PromptVersion>(`/prompts/${promptId}/versions`, {
      method: "POST",
      json: body,
    }),
  compareVersions: (promptId: string, v1: number, v2: number): Promise<CompareVersionsResponse> =>
    apiFetch<CompareVersionsResponse>(`/prompts/${promptId}/versions/compare?v1=${v1}&v2=${v2}`),

  // Test Sets
  listTestSets: (): Promise<TestSet[]> => apiFetch<TestSet[]>("/test-sets"),
  createTestSet: (body: { name: string; description?: string }): Promise<TestSet> =>
    apiFetch<TestSet>("/test-sets", { method: "POST", json: body }),

  // Test Cases
  listTestCases: (testSetId: string): Promise<TestCase[]> =>
    apiFetch<TestCase[]>(`/test-sets/${testSetId}/cases`),
  createTestCase: (
    testSetId: string,
    body: { input: string; expected_output: string },
  ): Promise<TestCase> =>
    apiFetch<TestCase>(`/test-sets/${testSetId}/cases`, {
      method: "POST",
      json: body,
    }),
  deleteTestCase: (testSetId: string, caseId: string): Promise<void> =>
    apiFetch<void>(`/test-sets/${testSetId}/cases/${caseId}`, {
      method: "DELETE",
    }),

  // Evals
  createEval: (body: {
    prompt_version_id: string;
    test_set_id: string;
    judge_provider: string;
    judge_model: string;
  }): Promise<EvalRun> => apiFetch<EvalRun>("/evals", { method: "POST", json: body }),
  getEval: (id: string): Promise<EvalRunWithSummary> =>
    apiFetch<EvalRunWithSummary>(`/evals/${id}`),
  getEvalResults: (id: string): Promise<EvalResult[]> =>
    apiFetch<EvalResult[]>(`/evals/${id}/results`),

  // Improve
  improvePrompt: (body: ImprovePromptBody): Promise<ImprovePromptResponse> =>
    apiFetch<ImprovePromptResponse>("/improve-prompt", {
      method: "POST",
      json: body,
    }),
  improvePromptStream,
};
