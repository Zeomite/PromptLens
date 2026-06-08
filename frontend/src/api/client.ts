const BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  (import.meta.env.PROD ? "/api" : "http://localhost:3001");

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  let body = init?.body;
  if (init?.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers,
    body,
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const parsed = text ? safeParse(text) : null;
  if (!res.ok) {
    let msg = `Request failed: ${res.status}`;
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const err = (parsed as { error?: unknown }).error;
      if (typeof err === "string" && err) {
        msg = err;
      } else if (err instanceof Error) {
        msg = err.message;
      }
    } else if (typeof parsed === "string" && parsed) {
      msg = parsed;
    }
    throw new ApiError(msg, res.status, parsed);
  }
  return parsed as T;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export { BASE_URL };
