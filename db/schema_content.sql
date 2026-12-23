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
  source     TEXT,                        -- plik lub skrypt źródłowy
  rights     TEXT                         -- status praw, np. 'own' | 'generated'
);

CREATE TABLE courses (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  lang          TEXT NOT NULL,            -- 'en' | 'pl'
  source_bank   TEXT NOT NULL,            -- identyfikator banku pytań
  title         TEXT NOT NULL,
  description   TEXT,
  tagline       TEXT,
  quiz_type     TEXT NOT NULL DEFAULT 'standard',
  kind          TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'interactive', 'lesson')),
  icon_image_id INTEGER REFERENCES images(id),
  hero_image_id INTEGER REFERENCES images(id),
  sort_order    INTEGER NOT NULL DEFAULT 0,
  -- egzamin próbny kursu; NULL = kurs bez egzaminu
  exam_questions    INTEGER,
  exam_minutes      INTEGER,
  exam_pass_percent INTEGER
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
  id               TEXT PRIMARY KEY,                -- stabilny identyfikator postępów w user.db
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
  -- Status należy do PYTANIA, nie do modułu: pytanie w kilku modułach ma jeden status i jeden stan nauki.
  status           TEXT NOT NULL DEFAULT 'imported'
                   CHECK (status IN ('imported', 'needs_review', 'in_correction', 'validated', 'published', 'blocked', 'retired')),
  key_status       TEXT,
  source_ref       TEXT,                         -- identyfikator w banku źródłowym
  explanation_sources TEXT NOT NULL DEFAULT '[]',-- JSON: [{url, lokalizator, data_sprawdzenia}]
  revision         INTEGER NOT NULL DEFAULT 1,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Układ osobno od treści: pytanie może należeć do wielu modułów (M:N). Przeniesienie pytania między modułami
-- nie zmienia jego statusu ani stanu nauki użytkownika.
CREATE TABLE module_questions (
  module_id   TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (module_id, question_id)
);

-- Scalenie duplikatów: stary identyfikator wskazuje na nowy; user.db przepisuje stan nauki wg aliasów.
CREATE TABLE question_aliases (
  old_id     TEXT PRIMARY KEY,
  new_id     TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE answer_options (
  id             TEXT PRIMARY KEY,
  question_id    TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text           TEXT,                           -- może być NULL, gdy odpowiedź to sama grafika
  image_id       INTEGER REFERENCES images(id),  -- grafika odpowiedzi (nowość względem oryginału)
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
  category     TEXT NOT NULL,                    -- np. 'klucz_niezweryfikowany', 'weryfikacja_wizualna'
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
CREATE INDEX idx_module_questions_mod  ON module_questions(module_id, position);
CREATE INDEX idx_module_questions_q    ON module_questions(question_id);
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
  position      INTEGER NOT NULL DEFAULT 0,
  -- opcje układu listy i kart rozdziału, JSON: {itemLabel, listLabel, listThumbs, intro, cardSection, justify} (src/db/types.ts)
  options       TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE theory_figures (
  id          TEXT PRIMARY KEY,
  chapter_id  TEXT NOT NULL REFERENCES theory_chapters(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  caption     TEXT,
  alt_text    TEXT,
  rule_ref    TEXT,
  subtitle    TEXT,                            -- podtytuł karty (np. nazwa obcojęzyczna)
  tag         TEXT,                            -- JSON {label, tone: success|gold|neutral}: znacznik karty
  body        TEXT NOT NULL DEFAULT '[]',      -- karta: lista bloków JSON (CardBlock w src/db/types.ts)
  image_id    INTEGER REFERENCES images(id),   -- NULL = karta bez ilustracji
  source      TEXT,                            -- plik/skrypt, z którego pochodzi grafika
  status      TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'retired')),
  position    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_theory_chapters_parent ON theory_chapters(parent_id, position);

-- Dodatkowe ilustracje karty
CREATE TABLE theory_figure_images (
  figure_id TEXT NOT NULL REFERENCES theory_figures(id) ON DELETE CASCADE,
  image_id  INTEGER NOT NULL REFERENCES images(id),
  caption   TEXT,
  position  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (figure_id, position)
);
CREATE INDEX idx_theory_figures_chapter ON theory_figures(chapter_id, position);

-- POWIĄZANIA pytanie ↔ karta teorii: „Zobacz w teorii”.
CREATE TABLE question_theory_links (
  question_id TEXT NOT NULL REFERENCES questions(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('figure')),
  target_id   TEXT NOT NULL,
  source      TEXT,
  PRIMARY KEY (question_id, target_type, target_id)
);
CREATE INDEX idx_question_theory_links_target ON question_theory_links(target_type, target_id);

-- AWATARY: postacie do wyboru w profilu (wybór zapisany w user.db -> settings.avatar)
CREATE TABLE avatars (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  image_id  INTEGER NOT NULL REFERENCES images(id),
  alt_text  TEXT,
  position  INTEGER NOT NULL DEFAULT 0,
  status    TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'retired'))
);

-- MASKOTKA: (postać, poza aplikacji) -> grafika w tabeli images (ta sama grafika może obsługiwać kilka póz)
CREATE TABLE mascot_images (
  avatar_id TEXT NOT NULL REFERENCES avatars(id),   -- postać (awatar); każda ma własny zestaw póz
  pose      TEXT NOT NULL,                      -- klucz pozy używany w kodzie (MascotPose)
  image_id  INTEGER NOT NULL REFERENCES images(id),
  situation TEXT,                              -- gdzie i kiedy poza jest używana
  alt_text  TEXT,
  status    TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'offstyle', 'retired')),
  PRIMARY KEY (avatar_id, pose)
);

-- SYTUACJE maskotki: klucz sytuacji używany w kodzie -> poza (mascot_images.pose); kod nie zna nazw póz
CREATE TABLE mascot_situations (
  situation TEXT PRIMARY KEY,
  pose      TEXT NOT NULL
);

-- DŹWIĘKI treści (np. odsłuch na kartach Teorii); widżet wskazuje soundId w params
CREATE TABLE sounds (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  name   TEXT NOT NULL UNIQUE,
  mime   TEXT NOT NULL,
  bytes  INTEGER NOT NULL,
  data   BLOB NOT NULL,
  source TEXT
);

-- TEKSTY interfejsu zależne od tematu treści: nadpisują neutralne teksty domyślne z src/i18n
CREATE TABLE ui_texts (
  lang  TEXT NOT NULL,
  key   TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (lang, key)
);

-- RANGI: próg poziomu (nazwy w ui_texts: rank.<id>); brak wierszy = aplikacja bez rang
CREATE TABLE ranks (
  id        TEXT PRIMARY KEY,
  min_level INTEGER NOT NULL
);

-- SŁOWNIK terminów. Klucz (id, lang): to samo pojęcie może mieć definicję w wielu językach.
CREATE TABLE glossary_terms (
  id         TEXT NOT NULL,
  lang       TEXT NOT NULL,
  term       TEXT NOT NULL,                      -- fraza do wyszukania w tekście (bez rozróżniania wielkości liter)
  aliases    TEXT NOT NULL DEFAULT '[]',         -- JSON; dziś puste
  definition TEXT NOT NULL,
  category   TEXT,
  PRIMARY KEY (id, lang)
);
CREATE INDEX idx_glossary_lang ON glossary_terms(lang);
