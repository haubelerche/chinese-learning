import type { Db } from "./sqlite";

/** Migration cho learner.db. Chỉ thêm migration mới ở cuối; không sửa migration đã phát hành. */
export const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
CREATE TABLE user_profile (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE study_plans (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  reason TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL
);
CREATE TABLE study_sessions (
  id TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,
  mode TEXT NOT NULL,
  planned_minutes INTEGER NOT NULL,
  status TEXT NOT NULL,
  blocks TEXT NOT NULL,
  cursor TEXT NOT NULL,
  started_at TEXT,
  ended_at TEXT,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  summary TEXT
);
CREATE INDEX idx_sessions_date ON study_sessions(local_date);
CREATE TABLE study_time (
  local_date TEXT PRIMARY KEY,
  seconds INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE lesson_progress (
  lesson_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  step_index INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  completed_at TEXT,
  cards_created INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  client_submission_id TEXT NOT NULL UNIQUE,
  session_id TEXT,
  lesson_id TEXT,
  exercise_id TEXT,
  review_card_id TEXT,
  pool TEXT NOT NULL,
  target_skill TEXT,
  macro_skill TEXT,
  item_ids TEXT NOT NULL,
  response TEXT NOT NULL,
  is_correct INTEGER,
  score REAL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  hints_used INTEGER NOT NULL DEFAULT 0,
  answer_revealed INTEGER NOT NULL DEFAULT 0,
  self_rating TEXT,
  is_tracing INTEGER NOT NULL DEFAULT 0,
  client_created_at TEXT,
  server_recorded_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  result TEXT NOT NULL
);
CREATE INDEX idx_attempts_date ON attempts(local_date);
CREATE INDEX idx_attempts_exercise ON attempts(exercise_id);
CREATE TABLE review_cards (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  card_type TEXT NOT NULL,
  fsrs TEXT NOT NULL,
  due_at TEXT NOT NULL,
  state INTEGER NOT NULL,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  suspended INTEGER NOT NULL DEFAULT 0,
  source_lesson_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(item_id, skill, card_type)
);
CREATE INDEX idx_cards_due ON review_cards(due_at);
CREATE TABLE review_events (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL UNIQUE REFERENCES attempts(id),
  card_id TEXT NOT NULL REFERENCES review_cards(id),
  rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  before TEXT NOT NULL,
  after TEXT NOT NULL,
  before_state INTEGER NOT NULL,
  elapsed_days REAL NOT NULL,
  scheduler_version TEXT NOT NULL
);
CREATE INDEX idx_events_card ON review_events(card_id, reviewed_at);
CREATE TABLE skill_mastery (
  item_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence_count INTEGER NOT NULL,
  last_evidence_at TEXT,
  delayed_correct INTEGER NOT NULL DEFAULT 0,
  delayed_total INTEGER NOT NULL DEFAULT 0,
  rule_version TEXT NOT NULL,
  PRIMARY KEY (item_id, skill)
);
CREATE TABLE mistakes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  detail_vi TEXT NOT NULL,
  example_attempt_ids TEXT NOT NULL,
  occurrences INTEGER NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  status TEXT NOT NULL,
  correct_streak INTEGER NOT NULL DEFAULT 0,
  resolved_by_attempt_id TEXT,
  UNIQUE(kind, item_id)
);
CREATE TABLE assessments (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  lesson_id TEXT,
  curriculum_version_id TEXT,
  started_at TEXT,
  completed_at TEXT,
  exercise_ids TEXT NOT NULL,
  unseen_only INTEGER NOT NULL,
  result TEXT,
  rule_id TEXT,
  passed INTEGER
);
CREATE TABLE ai_interactions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  input_refs TEXT,
  raw_output TEXT,
  parsed_output TEXT,
  validation_status TEXT NOT NULL,
  latency_ms INTEGER,
  tokens_in INTEGER,
  tokens_out INTEGER,
  attempt_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE ai_usage (
  local_date TEXT PRIMARY KEY,
  calls INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE ai_cache (
  key TEXT PRIMARY KEY,
  output TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE recordings (
  id TEXT PRIMARY KEY,
  attempt_id TEXT,
  exercise_id TEXT,
  file_path TEXT NOT NULL,
  mime TEXT NOT NULL,
  duration_ms INTEGER,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE reading_events (
  id TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,
  passage_id TEXT NOT NULL,
  item_id TEXT,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE user_mnemonics (
  char_id TEXT PRIMARY KEY,
  text_vi TEXT NOT NULL,
  author TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`,
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export function migrate(db: Db): number {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const row = db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null };
  const current = row.v ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, new Date().toISOString());
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return SCHEMA_VERSION;
}

/** Bảng dữ liệu người học, theo thứ tự an toàn để xóa/nhập (con trước cha khi xóa). */
export const LEARNER_TABLES = [
  "user_profile",
  "study_plans",
  "study_sessions",
  "study_time",
  "lesson_progress",
  "attempts",
  "review_cards",
  "review_events",
  "skill_mastery",
  "mistakes",
  "assessments",
  "ai_interactions",
  "ai_usage",
  "recordings",
  "reading_events",
  "user_mnemonics",
] as const;
