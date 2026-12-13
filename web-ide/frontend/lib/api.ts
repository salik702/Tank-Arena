import type {
  CancelResult,
  Health,
  Job,
  JobList,
  WorkspaceFile,
  WorkspaceFileContent,
} from "./types";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

interface ErrorDetail {
  code?: string;
  message?: string;
  hint?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly hint: string | null;

  constructor(status: number, code: string, message: string, hint: string | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

function friendlyNetworkError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof DOMException && error.name === "AbortError") {
    return new ApiError(
      0,
      "timeout",
      "The backend did not answer in time.",
      "Check the backend console. EMU8086 can take several minutes on a large source under load.",
    );
  }
  return new ApiError(
    0,
    "backend_unreachable",
    `Cannot reach the backend at ${API_BASE}.`,
    "Start it with `python run.py` from web-ide/backend, then press Recheck.",
  );
}

async function readError(response: Response): Promise<ApiError> {
  let code = `http_${response.status}`;
  let message = response.statusText || "Request failed.";
  let hint: string | null = null;
  try {
    const body = (await response.json()) as { detail?: ErrorDetail | string };
    if (typeof body.detail === "string") {
      message = body.detail;
    } else if (body.detail) {
      code = body.detail.code ?? code;
      message = body.detail.message ?? message;
      hint = body.detail.hint ?? null;
    }
  } catch {
    // Non-JSON error response: keep the status text.
  }
  return new ApiError(response.status, code, message, hint);
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 30_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as T;
  } catch (error) {
    throw friendlyNetworkError(error);
  } finally {
    clearTimeout(timer);
  }
}

async function requestBytes(
  path: string,
  timeoutMs = 60_000,
): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw await readError(response);
    return await response.arrayBuffer();
  } catch (error) {
    throw friendlyNetworkError(error);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health(): Promise<Health> {
    return request<Health>("/api/health", {}, 15_000);
  },

  redetect(): Promise<{ assembler: Health["assembler"]; dos: Health["dos"] }> {
    return request("/api/assembler/redetect", { method: "POST" }, 20_000);
  },

  workspace(): Promise<{ files: WorkspaceFile[] }> {
    return request("/api/workspace");
  },

  file(id: string): Promise<WorkspaceFileContent> {
    return request(`/api/workspace/files/${encodeURIComponent(id)}`);
  },

  saveFile(id: string, content: string): Promise<WorkspaceFileContent> {
    return request(
      `/api/workspace/files/${encodeURIComponent(id)}`,
      { method: "PUT", body: JSON.stringify({ content }) },
      30_000,
    );
  },

  resetFile(id: string): Promise<WorkspaceFileContent> {
    return request(
      `/api/workspace/files/${encodeURIComponent(id)}/reset`,
      { method: "POST" },
      30_000,
    );
  },

  compile(source: string, sourceName: string): Promise<Job> {
    return request(
      "/api/compile",
      {
        method: "POST",
        body: JSON.stringify({ source, source_name: sourceName }),
      },
      660_000,
    );
  },

  jobs(): Promise<JobList> {
    return request("/api/jobs", {}, 15_000);
  },

  cancelJob(id: string): Promise<CancelResult> {
    return request(
      `/api/jobs/${encodeURIComponent(id)}/cancel`,
      { method: "POST" },
      20_000,
    );
  },

  dosImage(id: string): Promise<ArrayBuffer> {
    return requestBytes(`/api/jobs/${encodeURIComponent(id)}/dos-image`, 60_000);
  },

  programUrl(id: string): string {
    return `${API_BASE}/api/jobs/${encodeURIComponent(id)}/program.com`;
  },

  imageUrl(id: string): string {
    return `${API_BASE}/api/jobs/${encodeURIComponent(id)}/dos-image`;
  },

  listingUrl(id: string): string {
    return `${API_BASE}/api/jobs/${encodeURIComponent(id)}/listing`;
  },
};

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.hint ? `${error.message} ${error.hint}` : error.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}
