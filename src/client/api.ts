"use client";
/** Gọi API + hàng đợi nộp bài bền vững (giữ clientSubmissionId khi tải lại trang). */

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(`/api/${path}`, {
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("auth/")) window.location.href = "/login";
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Lỗi ${res.status}`);
  return data as T;
}

const PENDING_KEY = "cl.pendingSubmissions";

function readPending(): Record<string, unknown>[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function writePending(list: Record<string, unknown>[]) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {
    /* bộ nhớ trình duyệt bị chặn — vẫn gửi bình thường */
  }
}

export function newSubmissionId(): string {
  return crypto.randomUUID();
}

/**
 * Nộp bài: lưu tạm trước khi gửi; retry dùng CÙNG clientSubmissionId → server không ghi hai lần.
 */
export async function submitAttempt<T = any>(payload: Record<string, unknown> & { clientSubmissionId: string }): Promise<T> {
  const list = readPending().filter((p) => p.clientSubmissionId !== payload.clientSubmissionId);
  writePending([...list, payload]);
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await api<T>("attempts", { method: "POST", json: payload });
      writePending(readPending().filter((p) => p.clientSubmissionId !== payload.clientSubmissionId));
      return r;
    } catch (e) {
      lastErr = e;
      if (e instanceof ApiError && e.status < 500) {
        writePending(readPending().filter((p) => p.clientSubmissionId !== payload.clientSubmissionId));
        throw e;
      }
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Gửi lại các lượt nộp còn treo (gọi khi mở app). */
export async function flushPending() {
  for (const p of readPending()) {
    try {
      await api("attempts", { method: "POST", json: p });
      writePending(readPending().filter((x) => x.clientSubmissionId !== p.clientSubmissionId));
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) writePending(readPending().filter((x) => x.clientSubmissionId !== p.clientSubmissionId));
    }
  }
}
