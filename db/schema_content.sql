-- Schemat content.db (treść: kursy -> moduły -> pytania). Wersja schematu w PRAGMA user_version i meta.schema_version.
-- Baza jest generowana skryptem scripts/seed_content_db.py i w aplikacji jest tylko do odczytu.
-- Postępy użytkownika trzymamy w osobnej user.db (patrz DB_CONTENT_PLAN.md).

PRAGMA foreign_keys = ON;

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Grafiki w bazie. Deduplikacja po sha256: ten sam plik używany w wielu miejscach to jeden wiersz.
CREATE TABLE images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sha256     TEXT NOT NULL UNIQUE,
  mime       TEXT NOT NULL,               -- image/png | image/jpeg | image/webp
  width      INTEGER,
  height     INTEGER,
  bytes      INTEGER NOT NULL,
  data       BLOB NOT NULL,
  alt_text   TEXT,                        -- domyślny opis (można nadpisać przy użyciu)
  source     TEXT,                        -- plik/skrypt źródłowy, np. 'test:x.png'
  rights     TEXT                         -- status praw, np. 'own' | 'generated'
);

CREATE TABLE courses (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  lang          TEXT NOT NULL,            -- 'en' | 'pl'
  source_bank   TEXT NOT NULL,            -- identyfikator banku źródłowego, np. 'test'
  title         TEXT NOT NULL,
  description   TEXT,
  tagline       TEXT,
  quiz_type     TEXT NOT NULL DEFAULT 'standard',
  kind          TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'interactive', 'lesson')),
  icon_image_id INTEGER REFERENCES images(id),
  hero_image_id INTEGER REFERENCES images(id),
  sort_order    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE modules (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT,
  kind        TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'interactive', 'lesson')),
  skills      TEXT NOT NULL DEFAULT '[]', -- JSON: lista umiejętności (moduły interaktywne)
  image_id    INTEGER REFERENCES images(id),
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE questions (
  id               TEXT PRIMARY KEY,
  module_id        TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  text             TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'single' CHECK (type IN ('single', 'multi')),
  difficulty       TEXT NOT NULL DEFAULT 'medium',
  hint             TEXT,
  explanation      TEXT,
  mnemonic         TEXT,
  tags             TEXT NOT NULL DEFAULT '[]',   -- JSON
  sort_order       INTEGER NOT NULL DEFAULT 0,
  front            TEXT,
  back             TEXT,
  reversible       INTEGER NOT NULL DEFAULT 0,
  glossary_suppress_until_answered TEXT NOT NULL DEFAULT '[]',
  image_id         INTEGER REFERENCES images(id), -- grafika w treści pytania
  image_alt_text   TEXT,
  -- walidacja i obieg poprawek (patrz DB_CONTENT_PLAN.md)
  status           TEXT NOT NULL DEFAULT 'imported'
                   CHECK (status IN ('imported', 'needs_review', 'in_correction', 'validated', 'published', 'blocked')),
  key_status       TEXT,                         -- np. 'confirmed'
  source_ref       TEXT,                         -- identyfikator w banku źródłowym, np. 'test:q1'
  explanation_sources TEXT NOT NULL DEFAULT '[]',-- JSON: [{url, lokalizator, data_sprawdzenia}]
  revision         INTEGER NOT NULL DEFAULT 1,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE answer_options (
  id             TEXT PRIMARY KEY,
  question_id    TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text           TEXT,                           -- może być NULL, gdy odpowiedź to sama grafika
  image_id       INTEGER REFERENCES images(id),  -- grafika odpowiedzi
  image_alt_text TEXT,
  is_correct     INTEGER NOT NULL DEFAULT 0,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  feedback       TEXT,
  CHECK (text IS NOT NULL OR image_id IS NOT NULL)
);

-- Grafiki w uzasadnieniu (dowolna liczba, w kolejności), pokazywane pod tekstem wyjaśnienia.
CREATE TABLE explanation_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  image_id    INTEGER NOT NULL REFERENCES images(id),
  caption     TEXT,
  alt_text    TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

-- Obieg poprawek: zgłoszone problemy i historia zmian treści.
CREATE TABLE review_issues (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  category     TEXT NOT NULL,                    -- np. 'missing_explanation'
  detail       TEXT,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'wontfix')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at  TEXT,
  resolution   TEXT
);

CREATE TABLE question_revisions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  changes      TEXT NOT NULL,                    -- JSON: {pole: {old, new}}
  reason       TEXT,
  author       TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_modules_course        ON modules(course_id, sort_order);
CREATE INDEX idx_questions_module      ON questions(module_id, sort_order);
CREATE INDEX idx_questions_status      ON questions(status);
CREATE INDEX idx_options_question      ON answer_options(question_id, sort_order);
CREATE INDEX idx_expl_images_question  ON explanation_images(question_id, sort_order);
CREATE INDEX idx_review_issues_q       ON review_issues(question_id, status);
CREATE INDEX idx_revisions_q           ON question_revisions(question_id, revision);

-- TEORIA: rozdziały (drzewo) i plansze/ryciny; grafiki w tabeli images
CREATE TABLE theory_chapters (
  id            TEXT PRIMARY KEY,
  parent_id     TEXT REFERENCES theory_chapters(id) ON DELETE CASCADE,  -- NULL = rozdział najwyższego poziomu
  lang          TEXT NOT NULL,
  title         TEXT NOT NULL,
  description   TEXT,
  icon_image_id INTEGER REFERENCES images(id),
  position      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE theory_figures (
  id          TEXT PRIMARY KEY,
  chapter_id  TEXT NOT NULL REFERENCES theory_chapters(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  caption     TEXT,
  alt_text    TEXT,
  rule_ref    TEXT,                            -- odwołanie do przepisu, np. 'Reguła 1'
  image_id    INTEGER NOT NULL REFERENCES images(id),
  source      TEXT,                            -- plik/skrypt, z którego pochodzi grafika
  status      TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'retired')),
  position    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_theory_chapters_parent ON theory_chapters(parent_id, position);
CREATE INDEX idx_theory_figures_chapter ON theory_figures(chapter_id, position);