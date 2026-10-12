import { getContentDb } from './content';
import type { Course, ExplanationImage, Option, Question, QuizModule, TheoryChapter, TheoryFigure } from './types';

// Aplikacja pokazuje wyłącznie pytania opublikowane (patrz obieg walidacji w DB_CONTENT_PLAN.md)
const PUBLISHED = "q.status = 'published'";

/** Id sesji: moduł (lekcja), 'challenge' (zapisane kursy) albo 'challenge:<courseId>'. */
export const CHALLENGE_ID = 'challenge';

export async function getCourses(): Promise<Course[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{
    id: string; title: string; description: string | null; kind: string; lang: string;
    icon_image_id: number | null; module_count: number; question_count: number;
  }>(
    `SELECT c.id, c.title, c.description, c.kind, c.lang, c.icon_image_id,
            (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) AS module_count,
            (SELECT COUNT(*) FROM questions q JOIN modules m ON m.id = q.module_id
              WHERE m.course_id = c.id AND ${PUBLISHED}) AS question_count
       FROM courses c ORDER BY c.sort_order, c.title`,
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, description: r.description, kind: r.kind, lang: r.lang,
    iconImageId: r.icon_image_id, moduleCount: r.module_count, questionCount: r.question_count,
  }));
}

export async function getCourse(id: string): Promise<Course | undefined> {
  return (await getCourses()).find((c) => c.id === id);
}

export async function getModules(courseId: string): Promise<QuizModule[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{
    id: string; course_id: string; title: string; description: string | null; kind: string; question_count: number;
  }>(
    `SELECT m.id, m.course_id, m.title, m.description, m.kind,
            (SELECT COUNT(*) FROM questions q WHERE q.module_id = m.id AND ${PUBLISHED}) AS question_count
       FROM modules m WHERE m.course_id = ? ORDER BY m.sort_order, m.title`,
    [courseId],
  );
  return rows.map((r) => ({
    id: r.id, courseId: r.course_id, title: r.title, description: r.description, kind: r.kind, questionCount: r.question_count,
  }));
}

export async function getModule(id: string): Promise<QuizModule | undefined> {
  const db = await getContentDb();
  const r = await db.getFirstAsync<{ course_id: string }>('SELECT course_id FROM modules WHERE id = ?', [id]);
  if (!r) return undefined;
  return (await getModules(r.course_id)).find((m) => m.id === id);
}

/** Id pytań kursu pogrupowane po module — do liczenia postępów. */
export async function getQuestionIdsByModule(courseId: string): Promise<Record<string, string[]>> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ module_id: string; id: string }>(
    `SELECT q.module_id, q.id FROM questions q JOIN modules m ON m.id = q.module_id
      WHERE m.course_id = ? AND ${PUBLISHED}`,
    [courseId],
  );
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.module_id] ||= []).push(r.id);
  return out;
}

/** Id pytań quizowych (bez duplikatów z M:N) pogrupowane po kursie — do liczenia postępu kursów. */
export async function getQuestionIdsByCourse(courseIds: string[]): Promise<Record<string, string[]>> {
  if (courseIds.length === 0) return {};
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ course_id: string; id: string }>(
    `SELECT DISTINCT m.course_id, q.id FROM questions q JOIN modules m ON m.id = q.module_id
      WHERE ${PUBLISHED} AND m.kind = 'quiz' AND m.course_id IN (${courseIds.map(() => '?').join(',')})`,
    courseIds,
  );
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.course_id] ||= []).push(r.id);
  return out;
}
/** Liczba pytań quizowych w podanych kursach (puste = wszystkie). */
export async function getTotals(courseIds: string[] = []): Promise<{ questions: number }> {
  const db = await getContentDb();
  const filter = courseIds.length ? `AND m.course_id IN (${courseIds.map(() => '?').join(',')})` : '';
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM questions q JOIN modules m ON m.id = q.module_id
      WHERE ${PUBLISHED} AND m.kind = 'quiz' ${filter}`,
    courseIds,
  );
  return { questions: r?.n ?? 0 };
}

async function hydrate(ids: string[]): Promise<Question[]> {
  if (ids.length === 0) return [];
  const db = await getContentDb();
  const ph = ids.map(() => '?').join(',');

  const qs = await db.getAllAsync<{
    id: string; module_id: string; text: string; type: string; hint: string | null; explanation: string | null;
    mnemonic: string | null; image_id: number | null; image_alt_text: string | null;
  }>(
    `SELECT id, module_id, text, type, hint, explanation, mnemonic, image_id, image_alt_text FROM questions WHERE id IN (${ph})`,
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
      id: q.id, moduleId: q.module_id, text: q.text, hint: q.hint, explanation: q.explanation, mnemonic: q.mnemonic,
      imageId: q.image_id, imageAlt: q.image_alt_text, multi: q.type === 'multi',
      options: optsBy.get(q.id) ?? [], explanationImages: exBy.get(q.id) ?? [],
    }];
  });
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Lekcja = `size` pytań z modułu. Najpierw te, których jeszcze nie opanowano (brak odpowiedzi lub ostatnia błędna),
 * potem opanowane; w obu grupach losowo. Moduł z mniejszą liczbą pytań daje je wszystkie.
 */
export async function getLesson(moduleId: string, size: number, answered: Record<string, boolean>): Promise<Question[]> {
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT q.id FROM questions q WHERE q.module_id = ? AND ${PUBLISHED}`,
    [moduleId],
  );
  const ids = rows.map((r) => r.id);
  const open = shuffle(ids.filter((id) => answered[id] !== true));
  const done = shuffle(ids.filter((id) => answered[id] === true));
  return hydrate([...open, ...done].slice(0, size));
}

/** Wyzwanie = `size` losowych pytań z podanych (zapisanych) kursów. */
export async function getChallenge(courseIds: string[], size: number): Promise<Question[]> {
  if (courseIds.length === 0) return [];
  const db = await getContentDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT q.id FROM questions q JOIN modules m ON m.id = q.module_id
      WHERE ${PUBLISHED} AND m.kind = 'quiz' AND m.course_id IN (${courseIds.map(() => '?').join(',')})
      ORDER BY RANDOM() LIMIT ?`,
    [...courseIds, size],
  );
  return hydrate(rows.map((r) => r.id));
}

export function isCorrect(q: Question, selected: string[]): boolean {
  const correct = q.options.filter((o) => o.correct).map((o) => o.id);
  return correct.length === selected.length && correct.every((c) => selected.includes(c));
}

/** Drzewo rozdziałów teorii z planszami (bez danych grafik — te czyta DbImage po image_id). */
export async function getTheory(): Promise<TheoryChapter[]> {
  const db = await getContentDb();
  const chapters = await db.getAllAsync<{ id: string; parent_id: string | null; title: string; description: string | null }>(
    'SELECT id, parent_id, title, description FROM theory_chapters ORDER BY position',
  );
  const figures = await db.getAllAsync<{
    id: string; chapter_id: string; title: string; caption: string | null; alt_text: string | null; rule_ref: string | null; image_id: number;
  }>(
    `SELECT id, chapter_id, title, caption, alt_text, rule_ref, image_id
       FROM theory_figures WHERE status = 'published' ORDER BY chapter_id, position`,
  );
  const figBy = new Map<string, TheoryFigure[]>();
  for (const f of figures) {
    const list = figBy.get(f.chapter_id) ?? [];
    list.push({ id: f.id, chapterId: f.chapter_id, title: f.title, caption: f.caption, alt: f.alt_text, ruleRef: f.rule_ref, imageId: f.image_id });
    figBy.set(f.chapter_id, list);
  }
  const nodes = new Map<string, TheoryChapter>(
    chapters.map((c) => [c.id, { id: c.id, title: c.title, description: c.description, figures: figBy.get(c.id) ?? [], children: [] }]),
  );
  const roots: TheoryChapter[] = [];
  for (const c of chapters) {
    const node = nodes.get(c.id)!;
    const parent = c.parent_id ? nodes.get(c.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}
