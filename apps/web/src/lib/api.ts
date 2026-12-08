/** Calls to the Sesen API. The worker's session token lives in this browser only (localStorage). */
const SESSION_KEY = "sesen.session";

export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    readonly code: string,
    /** The error body, for errors that carry detail (practice_required names its kind). */
    readonly data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

export function session(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveSession(token: string): void {
  try {
    localStorage.setItem(SESSION_KEY, token);
  } catch {
    /* private mode: the session lasts for this visit only */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* nothing saved */
  }
}

export async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const token = session();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "unknown", data as Record<string, unknown>);
  return data;
}
