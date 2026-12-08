/** Cấu hình server (chỉ đọc ở server). Thiếu biến → giá trị mặc định an toàn. */
import path from "node:path";

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export function env() {
  const dataDir = process.env.DATA_DIR ?? "./data";
  return {
    appPasscode: process.env.APP_PASSCODE ?? "",
    contentDbPath: process.env.CONTENT_DB_PATH ?? path.join(dataDir, "content.db"),
    learnerDbPath: process.env.LEARNER_DB_PATH ?? path.join(dataDir, "learner.db"),
    dataDir,
    aiMode: (process.env.AI_MODE ?? "local") as "local" | "none" | "demo",
    llmProvider: (process.env.LLM_PROVIDER ?? "ollama") as "ollama" | "none",
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
    llmModel: process.env.LLM_MODEL ?? "qwen3.5:9b",
    llmNumCtx: num(process.env.LLM_NUM_CTX, 6144),
    llmKeepAlive: process.env.LLM_KEEP_ALIVE ?? "15m",
    llmTimeoutMs: num(process.env.LLM_TIMEOUT_MS, 60000),
    llmMaxCallsPerDay: num(process.env.LLM_MAX_CALLS_PER_DAY, 200),
    speechSidecarUrl: process.env.SPEECH_SIDECAR_URL ?? "",
    ttsProvider: (process.env.TTS_PROVIDER ?? "browser") as "browser" | "sidecar" | "none",
    sttProvider: (process.env.STT_PROVIDER ?? "none") as "sidecar" | "none",
    pronunciationProvider: "none" as const,
    tzDefault: process.env.TZ_DEFAULT ?? "Asia/Ho_Chi_Minh",
  };
}
export type Env = ReturnType<typeof env>;
