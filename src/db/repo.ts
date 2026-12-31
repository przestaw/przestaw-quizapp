// Repozytorium TREŚCI (content.db), tylko odczyt. NIE zna użytkownika ani user.db (USER_DB_CONTRACT.md §1, §5).
// Wszystkie funkcje zwracające identyfikatory pytań zwracają UNIKALNE id i tylko pytania `published`.
import { getContentDb } from './content';
import { readTheoryBody } from './widgets';
import type { Avatar, ChapterOptions, Course, ExplanationImage, GlossaryTerm, Option, Question, QuizModule, Rank, TheoryChapter, TheoryFigure, TheoryLink } from './types';

const PUBLISHED = "q.status = 'published'";

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(',');

function parseIds(json: string | null): string[] {
  try {
    const v = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Słownik terminów dla języka (pusty, jeśli brak definicji w tym języku). */
export async function getGlossary(lang: string): Promise<GlossaryTerm[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string; term: string; aliases: string | null; definition: string; category: string | null }>(
    'SELECT id, term, aliases, definition, category FROM glossary_terms WHERE lang = ? ORDER BY term',
    [lang],
  );
  // aliasy zapisane jako JSON (formy odmienione); tylko niepuste napisy
  return rows.map((r) => ({
    id: r.id, term: r.term, definition: r.definition, category: r.category,
    aliases: parseJsonArray<unknown>(r.aliases).filter((a): a is string => typeof a === 'string' && a.trim() !== ''),
  }));
}

/** Wszystkie kursy z liczbą modułów i opublikowanych pytań oraz konfiguracją egzaminu. */
export async function getCourses(): Promise<Course[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{
    id: string; title: string; description: string | null; kind: string; lang: string;
    icon_image_id: number | null; module_count: number; question_count: number;
    exam_questions: number | null; exam_minutes: number | null; exam_pass_percent: number | null;
  }>(
    `SELECT c.id, c.title, c.description, c.kind, c.lang, c.icon_image_id, c.exam_questions, c.exam_minutes, c.exam_pass_percent,
            (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) AS module_count,
            (SELECT COUNT(DISTINCT mq.question_id)
               FROM module_questions mq
               JOIN modules m ON m.id = mq.module_id
               JOIN questions q ON q.id = mq.question_id
              WHERE m.course_id = c.id AND ${PUBLISHED}) AS question_count
       FROM courses c ORDER BY c.sort_order, c.title`,
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, description: r.description, kind: r.kind, lang: r.lang,
    iconImageId: r.icon_image_id, moduleCount: r.module_count, questionCount: r.question_count,
    exam: r.exam_questions && r.exam_minutes && r.exam_pass_percent != null
      ? { questions: r.exam_questions, minutes: r.exam_minutes, passPercent: r.exam_pass_percent }
      : null,
  }));
}

/** Tablica JSON z kolumny; niepoprawny JSON = pusta tablica. */
function parseJsonArray<T>(json: string | null): T[] {
  try {
    const v = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Obiekt JSON z kolumny; niepoprawny JSON lub nie-obiekt = null. */
function parseJsonObject<T extends object>(json: string | null): T | null {
  try {
    const v = JSON.parse(json ?? 'null');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null;
  } catch {
    return null;
  }
}

/** Kurs po id (z liczbami i egzaminem jak w getCourses). */
export async function getCourse(id: string): Promise<Course | undefined> {
  return (await getCourses()).find((c) => c.id === id);
}

/** Moduły kursu w kolejności sortowania, z liczbą opublikowanych pytań. */
export async function getModules(courseId: string): Promise<QuizModule[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{
    id: string; course_id: string; title: string; description: string | null; kind: string; image_id: number | null; question_count: number;
  }>(
    `SELECT m.id, m.course_id, m.title, m.description, m.kind, m.image_id,
            (SELECT COUNT(*) FROM module_questions mq JOIN questions q ON q.id = mq.question_id
              WHERE mq.module_id = m.id AND ${PUBLISHED}) AS question_count
       FROM modules m WHERE m.course_id = ? ORDER BY m.sort_order, m.title`,
    [courseId],
  );
  return rows.map((r) => ({
    id: r.id, courseId: r.course_id, title: r.title, description: r.description, kind: r.kind,
    imageId: r.image_id, questionCount: r.question_count,
  }));
}

/** Moduł po id (jak w getModules); undefined = brak modułu. */
export async function getModule(id: string): Promise<QuizModule | undefined> {
  const db = await getContentDb();
  const r = await db.getFirstAsync<{ course_id: string }>('SELECT course_id FROM modules WHERE id = ?', [id]);
  if (!r) return undefined;
  return (await getModules(r.course_id)).find((m) => m.id === id);
}

/** Id pytań modułu w kolejności modułu. */
export async function getModuleQuestionIds(moduleId: string): Promise<string[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT mq.question_id AS id FROM module_questions mq JOIN questions q ON q.id = mq.question_id
      WHERE mq.module_id = ? AND ${PUBLISHED} ORDER BY mq.position`,
    [moduleId],
  );
  return rows.map((r) => r.id);
}

/** Id pytań kursu pogrupowane po module (pytanie może wystąpić w kilku modułach). */
export async function getQuestionIdsByModule(courseId: string): Promise<Record<string, string[]>> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ module_id: string; id: string }>(
    `SELECT mq.module_id AS module_id, mq.question_id AS id
       FROM module_questions mq
       JOIN modules m ON m.id = mq.module_id
       JOIN questions q ON q.id = mq.question_id
      WHERE m.course_id = ? AND ${PUBLISHED} ORDER BY mq.module_id, mq.position`,
    [courseId],
  );
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.module_id] ||= []).push(r.id);
  return out;
}

/** Unikalne id pytań quizowych (moduły `quiz`) pogrupowane po kursie. */
export async function getQuestionIdsByCourses(courseIds: string[]): Promise<Record<string, string[]>> {
  if (courseIds.length === 0) return {};
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ course_id: string; id: string }>(
    `SELECT DISTINCT m.course_id AS course_id, mq.question_id AS id
       FROM module_questions mq
       JOIN modules m ON m.id = mq.module_id
       JOIN questions q ON q.id = mq.question_id
      WHERE m.kind = 'quiz' AND ${PUBLISHED} AND m.course_id IN (${placeholders(courseIds.length)})`,
    courseIds,
  );
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.course_id] ||= []).push(r.id);
  return out;
}

/** Opublikowane pytania w kolejności `ids`; na egzaminie używa wariantu grafiki, jeśli istnieje. */
export async function getQuestionsByIds(ids: string[], { exam = false }: { exam?: boolean } = {}): Promise<Question[]> {
  if (ids.length === 0) return [];
  const db = await getContentDb();
  const ph = placeholders(ids.length);
  const hasExamImages = exam && await db.getFirstAsync(
    "SELECT 1 FROM main.sqlite_master WHERE type = 'table' AND name = 'question_exam_images'",
  );
  const imageId = hasExamImages
    ? 'COALESCE((SELECT image_id FROM main.question_exam_images WHERE question_id = q.id), q.image_id)'
    : 'q.image_id';

  const qs = await db.getAllAsync<{
    id: string; text: string; type: string; hint: string | null; explanation: string | null;
    mnemonic: string | null; image_id: number | null; image_alt_text: string | null; suppress: string; lang: string | null;
  }>(
    `SELECT q.id, q.text, q.type, q.hint, q.explanation, q.mnemonic, ${imageId} AS image_id, q.image_alt_text,
            q.glossary_suppress_until_answered AS suppress,
            (SELECT c.lang FROM module_questions mq JOIN modules m ON m.id = mq.module_id JOIN courses c ON c.id = m.course_id
              WHERE mq.question_id = q.id ORDER BY c.sort_order LIMIT 1) AS lang
       FROM questions q WHERE q.id IN (${ph}) AND ${PUBLISHED}`,
    ids,
  );
  const opts = await db.getAllAsync<{
    id: string; question_id: string; text: string | null; image_id: number | null; image_alt_text: string | null;
    is_correct: number; feedback: string | null;
  }>(
    `SELECT id, question_id, text, image_id, image_alt_text, is_correct, feedback
       FROM answer_options WHERE question_id IN (${ph}) ORDER BY question_id, sort_order`,
    ids,
  );
  const eximg = await db.getAllAsync<{ question_id: string; image_id: number; caption: string | null; alt_text: string | null }>(
    `SELECT question_id, image_id, caption, alt_text FROM explanation_images WHERE question_id IN (${ph}) ORDER BY question_id, sort_order`,
    ids,
  );

  const optsBy = new Map<string, Option[]>();
  for (const o of opts) {
    const list = optsBy.get(o.question_id) ?? [];
    list.push({ id: o.id, text: o.text, imageId: o.image_id, imageAlt: o.image_alt_text, correct: o.is_correct === 1, feedback: o.feedback });
    optsBy.set(o.question_id, list);
  }
  const exBy = new Map<string, ExplanationImage[]>();
  for (const e of eximg) {
    const list = exBy.get(e.question_id) ?? [];
    list.push({ imageId: e.image_id, caption: e.caption, alt: e.alt_text });
    exBy.set(e.question_id, list);
  }

  const byId = new Map(qs.map((q) => [q.id, q]));
  return ids.flatMap((id) => {
    const q = byId.get(id);
    if (!q) return [];
    return [{
      id: q.id, text: q.text, hint: q.hint, explanation: q.explanation, mnemonic: q.mnemonic,
      imageId: q.image_id, imageAlt: q.image_alt_text, multi: q.type === 'multi',
      lang: q.lang, glossarySuppress: parseIds(q.suppress),
      options: optsBy.get(q.id) ?? [], explanationImages: exBy.get(q.id) ?? [],
    }];
  });
}

/** Czy wybrane opcje to dokładnie zbiór poprawnych opcji pytania. */
export function isCorrect(q: Question, selected: string[]): boolean {
  const correct = q.options.filter((o) => o.correct).map((o) => o.id);
  return correct.length === selected.length && correct.every((c) => selected.includes(c));
}

/** „Zobacz w teorii”: opublikowane karty powiązane z pytaniem, wg tytułu. */
export async function getTheoryLinksForQuestion(questionId: string): Promise<TheoryLink[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ target_id: string; title: string }>(
    `SELECT l.target_id, f.title
       FROM question_theory_links l JOIN theory_figures f ON f.id = l.target_id AND f.status = 'published'
      WHERE l.question_id = ? ORDER BY f.title`,
    [questionId],
  );
  return rows.map((r) => ({ targetId: r.target_id, title: r.title }));
}

/** Postacie do wyboru w profilu (opublikowane), w kolejności z bazy. */
export async function getAvatars(): Promise<Avatar[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string; name: string; image_id: number; alt_text: string | null }>(
    "SELECT id, name, image_id, alt_text FROM avatars WHERE status = 'published' ORDER BY position",
  );
  return rows.map((r) => ({ id: r.id, name: r.name, imageId: r.image_id, alt: r.alt_text }));
}

let mascotIds: Promise<Record<string, Record<string, number>>> | null = null;

/**
 * Postać -> sytuacja -> id grafiki maskotki. Sytuacja (klucz z kodu) wskazuje pozę przez `mascot_situations`;
 * pomijamy pozy `retired`. Wynik w pamięci do końca sesji.
 */
export function getMascotImageIds(): Promise<Record<string, Record<string, number>>> {
  mascotIds ??= (async () => {
    const db = await getContentDb();
    const rows = await db.getAllAsync<{ avatar_id: string; situation: string; image_id: number }>(
      `SELECT mi.avatar_id, s.situation, mi.image_id
         FROM mascot_situations s JOIN mascot_images mi ON mi.pose = s.pose
         JOIN avatars a ON a.id = mi.avatar_id
        WHERE mi.status <> 'retired' ORDER BY a.position`,
    );
    const out: Record<string, Record<string, number>> = {};
    for (const r of rows) (out[r.avatar_id] ??= {})[r.situation] = r.image_id;
    return out;
  })().catch((e) => {
    mascotIds = null;
    throw e;
  });
  return mascotIds;
}

/** Drzewo rozdziałów Teorii z opublikowanymi kartami (bez danych grafik — te czyta DbImage po image_id). */
export async function getTheory(): Promise<TheoryChapter[]> {
  const db = await getContentDb();
  const chapters = await db.getAllAsync<{
    id: string; parent_id: string | null; lang: string; title: string; description: string | null; icon_image_id: number | null; options: string | null;
  }>('SELECT id, parent_id, lang, title, description, icon_image_id, options FROM theory_chapters ORDER BY position');
  const figures = await db.getAllAsync<{
    id: string; chapter_id: string; title: string; subtitle: string | null; tag: string | null; caption: string | null; alt_text: string | null;
    rule_ref: string | null; image_id: number | null; body: string | null;
  }>(
    `SELECT id, chapter_id, title, subtitle, tag, caption, alt_text, rule_ref, image_id, body
       FROM theory_figures WHERE status = 'published' ORDER BY chapter_id, position`,
  );
  const extras = await db.getAllAsync<{ figure_id: string; image_id: number; caption: string | null }>(
    'SELECT figure_id, image_id, caption FROM theory_figure_images ORDER BY figure_id, position',
  );
  const extraBy = new Map<string, { imageId: number; caption: string | null }[]>();
  for (const e of extras) {
    const list = extraBy.get(e.figure_id) ?? [];
    list.push({ imageId: e.image_id, caption: e.caption });
    extraBy.set(e.figure_id, list);
  }
  const figBy = new Map<string, TheoryFigure[]>();
  for (const f of figures) {
    const list = figBy.get(f.chapter_id) ?? [];
    list.push({
      id: f.id, chapterId: f.chapter_id, title: f.title, subtitle: f.subtitle, tag: parseJsonObject<NonNullable<TheoryFigure['tag']>>(f.tag),
      caption: f.caption, alt: f.alt_text, ruleRef: f.rule_ref, imageId: f.image_id,
      body: readTheoryBody(f.body, f.id), extraImages: extraBy.get(f.id) ?? [],
    });
    figBy.set(f.chapter_id, list);
  }
  const nodes = new Map<string, TheoryChapter>(
    chapters.map((c) => [c.id, {
      id: c.id, lang: c.lang, title: c.title, description: c.description, iconImageId: c.icon_image_id,
      options: parseJsonObject<ChapterOptions>(c.options) ?? {}, figures: figBy.get(c.id) ?? [], children: [],
    }]),
  );
  const roots: TheoryChapter[] = [];
  for (const c of chapters) {
    const node = nodes.get(c.id)!;
    const parent = c.parent_id ? nodes.get(c.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** Progi rang rosnąco (pusta lista = aplikacja bez rang). */
export async function getRanks(): Promise<Rank[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string; min_level: number }>('SELECT id, min_level FROM ranks ORDER BY min_level');
  return rows.map((r) => ({ id: r.id, minLevel: r.min_level }));
}

/** Teksty UI z bazy (nadpisują domyślne z i18n): język -> klucz -> tekst. */
export async function getUiTexts(): Promise<Record<string, Record<string, string>>> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ lang: string; key: string; value: string }>('SELECT lang, key, value FROM ui_texts');
  const out: Record<string, Record<string, string>> = {};
  for (const r of rows) (out[r.lang] ??= {})[r.key] = r.value;
  return out;
}

/** Dźwięk treści po id: typ MIME i bajty (np. do zapisania w cache i odtworzenia). */
export async function getSound(id: number): Promise<{ mime: string; data: Uint8Array } | null> {
  const db = await getContentDb();
  return db.getFirstAsync<{ mime: string; data: Uint8Array }>('SELECT mime, data FROM sounds WHERE id = ?', [id]);
}
