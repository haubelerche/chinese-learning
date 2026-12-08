/** Adapter LLM: Ollama (local), Null (tắt), Demo (phản hồi mẫu có nhãn DEMO). */
import { z } from "zod";
import { env } from "../env";

export type AiStatus = "ready" | "unavailable" | "busy" | "budget_exceeded" | "demo" | "model_missing";
export type AiFailure = "unavailable" | "timeout" | "invalid_output" | "budget_exceeded" | "http_error" | "aborted";

export interface AiMeta {
  model: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  attempts: number;
  raw?: string;
}

export interface GenerateReq<T> {
  task: string;
  promptVersion: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  schema: z.ZodType<T>;
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export type GenerateRes<T> = { ok: true; data: T; meta: AiMeta } | { ok: false; reason: AiFailure; message: string; meta: AiMeta };

export interface LlmAdapter {
  readonly id: string;
  readonly isDemo: boolean;
  status(): Promise<{ status: AiStatus; detail: string; model?: string; gpu?: string | null }>;
  generate<T>(req: GenerateReq<T>): Promise<GenerateRes<T>>;
}

// ---- trạng thái dùng chung trong process: hàng đợi 1 request, circuit breaker
const g = globalThis as unknown as { __llmChain?: Promise<unknown>; __llmWaiting?: number; __llmFails?: number; __llmOpenUntil?: number };
g.__llmChain ??= Promise.resolve();
g.__llmWaiting ??= 0;
g.__llmFails ??= 0;
g.__llmOpenUntil ??= 0;

export function queueDepth() {
  return g.__llmWaiting ?? 0;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  g.__llmWaiting!++;
  const run = g.__llmChain!.then(fn, fn);
  g.__llmChain = run.catch(() => undefined).finally(() => g.__llmWaiting!--);
  return run;
}

export class OllamaAdapter implements LlmAdapter {
  readonly isDemo = false;
  constructor(
    private baseUrl: string,
    private model: string,
    private numCtx: number,
    private keepAlive: string,
    private defaultTimeout: number,
  ) {}
  get id() {
    return `ollama:${this.model}`;
  }

  async status() {
    if (Date.now() < (g.__llmOpenUntil ?? 0)) return { status: "unavailable" as const, detail: "Tạm ngắt sau nhiều lỗi liên tiếp; sẽ thử lại sau ít phút.", model: this.model };
    try {
      const r = await fetch(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (!r.ok) return { status: "unavailable" as const, detail: `Ollama trả về HTTP ${r.status}`, model: this.model };
      const tags = (await r.json()) as { models?: { name: string }[] };
      if (!tags.models?.some((m) => m.name === this.model)) return { status: "model_missing" as const, detail: `Chưa có model ${this.model}. Chạy: ollama pull ${this.model}`, model: this.model };
      let gpu: string | null = null;
      try {
        const ps = (await (await fetch(`${this.baseUrl}/api/ps`, { signal: AbortSignal.timeout(2000) })).json()) as { models?: { name: string; size: number; size_vram: number }[] };
        const m = ps.models?.find((x) => x.name === this.model);
        if (m) gpu = `${Math.round((100 * m.size_vram) / Math.max(m.size, 1))}% GPU`;
      } catch {
        /* bỏ qua */
      }
      return { status: (queueDepth() > 0 ? "busy" : "ready") as AiStatus, detail: queueDepth() > 0 ? `Đang xử lý (${queueDepth()} yêu cầu)` : "Sẵn sàng", model: this.model, gpu };
    } catch {
      return { status: "unavailable" as const, detail: "Không kết nối được Ollama (http://127.0.0.1:11434). Hãy mở ứng dụng Ollama.", model: this.model };
    }
  }

  generate<T>(req: GenerateReq<T>): Promise<GenerateRes<T>> {
    return enqueue(() => this.doGenerate(req));
  }

  private async callOnce(req: GenerateReq<unknown>, messages: { role: string; content: string }[], timeoutMs: number) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error("timeout")), timeoutMs);
    const onAbort = () => ctrl.abort(new Error("aborted"));
    req.signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: this.model,
          stream: false,
          think: false,
          keep_alive: this.keepAlive,
          format: z.toJSONSchema(req.schema),
          options: { num_ctx: this.numCtx, temperature: req.temperature ?? 0.3 },
          messages: [{ role: "system", content: req.system }, ...messages],
        }),
      });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`), { kind: "http_error" });
      return (await res.json()) as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
    } finally {
      clearTimeout(timer);
      req.signal?.removeEventListener("abort", onAbort);
    }
  }

  private async doGenerate<T>(req: GenerateReq<T>): Promise<GenerateRes<T>> {
    const started = Date.now();
    const meta: AiMeta = { model: this.model, latencyMs: 0, tokensIn: 0, tokensOut: 0, attempts: 0 };
    if (Date.now() < (g.__llmOpenUntil ?? 0)) return { ok: false, reason: "unavailable", message: "Gia sư tạm ngắt sau nhiều lỗi liên tiếp.", meta };
    const messages: { role: string; content: string }[] = [...req.messages];
    const timeoutMs = req.timeoutMs ?? this.defaultTimeout;
    let lastErr = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      meta.attempts = attempt;
      try {
        const out = await this.callOnce(req as GenerateReq<unknown>, messages, timeoutMs);
        meta.tokensIn += out.prompt_eval_count ?? 0;
        meta.tokensOut += out.eval_count ?? 0;
        const raw = out.message?.content ?? "";
        meta.raw = raw;
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = undefined;
        }
        const v = req.schema.safeParse(parsed);
        if (v.success) {
          g.__llmFails = 0;
          meta.latencyMs = Date.now() - started;
          return { ok: true, data: v.data, meta };
        }
        lastErr = v.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
        messages.push({ role: "assistant", content: raw.slice(0, 2000) }, { role: "user", content: `JSON chưa đúng schema: ${lastErr}. Trả lời lại đúng schema.` });
        if (attempt === 2) {
          meta.latencyMs = Date.now() - started;
          return { ok: false, reason: "invalid_output", message: "Gia sư trả lời sai định dạng.", meta };
        }
      } catch (e) {
        const err = e as Error & { kind?: string };
        const aborted = req.signal?.aborted;
        const timeout = String(err?.message ?? err).includes("timeout") || err?.name === "TimeoutError";
        meta.latencyMs = Date.now() - started;
        if (aborted) return { ok: false, reason: "aborted", message: "Đã hủy.", meta };
        g.__llmFails = (g.__llmFails ?? 0) + 1;
        if ((g.__llmFails ?? 0) >= 3) g.__llmOpenUntil = Date.now() + 2 * 60_000;
        if (timeout) return { ok: false, reason: "timeout", message: "Gia sư phản hồi quá lâu.", meta };
        if (attempt === 2 || err.kind === "http_error") return { ok: false, reason: err.kind === "http_error" ? "http_error" : "unavailable", message: String(err.message), meta };
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    return { ok: false, reason: "invalid_output", message: lastErr, meta };
  }
}

export class NullAdapter implements LlmAdapter {
  readonly id = "none";
  readonly isDemo = false;
  async status() {
    return { status: "unavailable" as const, detail: "Gia sư AI đang tắt (LLM_PROVIDER=none hoặc AI_MODE=none)." };
  }
  async generate<T>(): Promise<GenerateRes<T>> {
    return { ok: false, reason: "unavailable", message: "Gia sư AI đang tắt.", meta: { model: "none", latencyMs: 0, tokensIn: 0, tokensOut: 0, attempts: 0 } };
  }
}

/** Demo: KHÔNG phải AI. Trả về phản hồi mẫu cố định, luôn gắn nhãn DEMO trên UI. */
export class DemoAdapter implements LlmAdapter {
  readonly id = "demo";
  readonly isDemo = true;
  constructor(private samples: Record<string, unknown>) {}
  async status() {
    return { status: "demo" as const, detail: "Chế độ DEMO: phản hồi mẫu cố định, không có AI nào đang chạy." };
  }
  async generate<T>(req: GenerateReq<T>): Promise<GenerateRes<T>> {
    const sample = this.samples[req.task];
    const v = req.schema.safeParse(sample);
    const meta = { model: "demo", latencyMs: 0, tokensIn: 0, tokensOut: 0, attempts: 1 };
    return v.success ? { ok: true, data: v.data, meta } : { ok: false, reason: "unavailable", message: "Không có mẫu DEMO cho tác vụ này.", meta };
  }
}

let override: LlmAdapter | null = null;
/** Cho test: thay adapter. */
export function setLlmAdapter(a: LlmAdapter | null) {
  override = a;
}

export function getLlm(demoSamples: Record<string, unknown> = {}): LlmAdapter {
  if (override) return override;
  const e = env();
  if (e.aiMode === "demo") return new DemoAdapter(demoSamples);
  if (e.aiMode === "none" || e.llmProvider === "none") return new NullAdapter();
  return new OllamaAdapter(e.ollamaBaseUrl, e.llmModel, e.llmNumCtx, e.llmKeepAlive, e.llmTimeoutMs);
}
