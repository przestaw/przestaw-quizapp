// Zmiana schematu user.db wymaga migracji i podbicia SCHEMA_VERSION.

/** Wersja schematu zapisywana w `PRAGMA user_version`. */
export const SCHEMA_VERSION = 4;

const MIGRATE_V1 = `
ALTER TABLE user_stats ADD COLUMN last_goal_date TEXT;
UPDATE user_stats SET last_goal_date = last_active_date WHERE streak_days > 0;
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

// Zapisany przebieg egzaminu (ustawienie saveExams). Tylko dodaje tabelę: istniejące wiersze zostają.
const EXAM_RECORDS_SQL = `
CREATE TABLE exam_records (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id      INTEGER NOT NULL UNIQUE REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  course_id       TEXT NOT NULL,
  content_version TEXT NOT NULL,
  started_at      INTEGER NOT NULL,
  finished_at     INTEGER NOT NULL,
  question_order  TEXT NOT NULL,
  items           TEXT NOT NULL,
  skipped         TEXT NOT NULL
);
CREATE INDEX idx_exam_records_course ON exam_records(course_id);
`;

// Starsze egzaminy bez zapisu przebiegu mają [] zarówno dla błędów, jak i pominięć.
const MIGRATE_V3 = `
ALTER TABLE question_state ADD COLUMN wrong_choice INTEGER NOT NULL DEFAULT 0;
UPDATE question_state SET wrong_choice = 1 WHERE question_id IN (
  SELECT question_id FROM answer_log WHERE is_correct = 0 AND chosen_options <> '[]'
);
`;

export function migrationSql(version: number | undefined): string {
  if (version === SCHEMA_VERSION) return '';
  if (version !== 0 && version !== 1 && version !== 2 && version !== 3) {
    throw new Error(`user.db: wersja ${version}, oczekiwano ${SCHEMA_VERSION}, a migracje nie istnieją`);
  }
  const steps = version === 0 ? SCHEMA_SQL : `${version === 1 ? MIGRATE_V1 : ''}${version < 3 ? EXAM_RECORDS_SQL : ''}${MIGRATE_V3}`;
  return `${steps}\nPRAGMA user_version = ${SCHEMA_VERSION};`;
}

/** DDL tworzący wszystkie tabele i indeksy user.db. */
export const SCHEMA_SQL = `
CREATE TABLE user_stats (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  xp               INTEGER NOT NULL DEFAULT 0,
  run              INTEGER NOT NULL DEFAULT 0,
  best_run         INTEGER NOT NULL DEFAULT 0,
  streak_days      INTEGER NOT NULL DEFAULT 0,
  last_goal_date   TEXT,
  last_active_date TEXT,
  display_name     TEXT,
  created_at       INTEGER NOT NULL
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE enrollments (
  course_id   TEXT PRIMARY KEY,
  enrolled_at INTEGER NOT NULL
);

CREATE TABLE question_state (
  question_id      TEXT PRIMARY KEY,
  streak_correct   INTEGER NOT NULL DEFAULT 0,
  last_correct     INTEGER,
  seen_count       INTEGER NOT NULL DEFAULT 0,
  wrong_count      INTEGER NOT NULL DEFAULT 0,
  wrong_choice     INTEGER NOT NULL DEFAULT 0,
  last_answered_at INTEGER,
  interval_days    INTEGER NOT NULL DEFAULT 0,
  due_at           TEXT,
  updated_at       INTEGER NOT NULL
);
CREATE INDEX idx_question_state_due ON question_state(due_at);

CREATE TABLE quiz_attempts (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  kind             TEXT NOT NULL CHECK (kind IN ('lesson', 'challenge', 'review', 'exam')),
  module_id        TEXT,
  started_at       INTEGER NOT NULL,
  completed_at     INTEGER,
  score            INTEGER NOT NULL DEFAULT 0,
  total_questions  INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  xp_earned        INTEGER NOT NULL DEFAULT 0,
  level_before     INTEGER,
  level_after      INTEGER
);

CREATE TABLE answer_log (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id     INTEGER NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id    TEXT NOT NULL,
  module_id      TEXT,
  is_correct     INTEGER NOT NULL,
  chosen_options TEXT NOT NULL DEFAULT '[]',
  answered_at    INTEGER NOT NULL,
  xp             INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_answer_log_attempt ON answer_log(attempt_id);
CREATE INDEX idx_answer_log_question ON answer_log(question_id);

CREATE TABLE daily_xp (
  date TEXT PRIMARY KEY,
  xp   INTEGER NOT NULL DEFAULT 0
);
${EXAM_RECORDS_SQL}`;
