// Repozytorium user.db. Kontrakt: USER_DB_CONTRACT.md §3. NIE zna content.db, UI, i18n ani ustawień.
import * as SQLite from 'expo-sqlite';
import { bump } from './events';
import { migrationSql } from './schema';
import { effectiveStreakDays, nextStreakDays } from './stats';
import { applyAnswer, dayKey, daysBetween, EMPTY_STATE, isMastered, MASTERED_STREAK, QuestionState } from './srs';
import { BEST_MIN_QUESTIONS } from './summary';
import { levelFromXp, xpForAnswer } from './xp';

const DB_NAME = 'user.db';

export type AttemptKind = 'lesson' | 'challenge' | 'review' | 'exam';
export type Candidate = { id: string; seen: boolean; lastAnsweredAt: number | null; dueAt: string | null; streakCorrect: number };
export type ProgressCounts = { total: number; seen: number; mastered: number; due: number };

export type UserStats = {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpPerLevel: number;
  run: number;
  bestRun: number;
  streakDays: number; // passa dni z wykonanym celem dziennym (wartość efektywna: 0, jeśli przerwana)
  lastGoalDate: string | null;
  lastActiveDate: string | null; // ostatnia odpowiedź (dowolna)
  displayName: string | null;
};

export type DailyGoal = {
  target: number; // 1..3 rodzajów ćwiczeń
  done: AttemptKind[]; // różne rodzaje wykonane dziś (lesson / challenge / review)
  remaining: number;
  completed: boolean;
};

export type GlobalCounts = { seen: number; mastered: number; attempts: number };

export type AnswerInput = {
  attemptId: number;
  questionId: string;
  moduleId: string | null;
  correct: boolean;
  chosen: string[];
  now?: Date;
};

/** Pytanie zapisanego egzaminu: opcje w kolejności pokazanej użytkownikowi, wybór i poprawne odpowiedzi. */
export type ExamRecordItem = { id: string; moduleId: string | null; options: string[]; selected: string[]; correct: string[] };
/** Przebieg egzaminu do zapisu razem z odpowiedziami; `questions` w kolejności losowania. */
export type ExamRecordInput = { courseId: string; contentVersion: string; startedAt: number; questions: ExamRecordItem[] };
/** Zapisany egzamin z wynikiem z quiz_attempts; `skipped` = pytania bez wyboru. */
export type ExamRecord = ExamRecordInput & {
  attemptId: number;
  finishedAt: number;
  questionOrder: string[];
  skipped: string[];
  score: number;
  total: number;
};

export type AnswerResult = {
  xpGained: number;
  xp: number;
  level: number;
  leveledUp: boolean;
  run: number;
  bestRun: number;
  mastered: boolean;
  justMastered: boolean;
  scheduleChanged: boolean;
  intervalDays: number;
  dueAt: string;
  nextReviewInDays: number;
};

export type AttemptSummary = {
  attemptId: number;
  kind: AttemptKind;
  moduleId: string | null;
  total: number;
  correct: number;
  percent: number;
  xpEarned: number;
  durationSeconds: number;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
  goalJustCompleted: boolean; // to zamknięcie próby wykonało cel dzienny (tylko przy pierwszym wywołaniu)
};

type StateRow = {
  question_id: string;
  streak_correct: number;
  last_correct: number | null;
  seen_count: number;
  wrong_count: number;
  last_answered_at: number | null;
  interval_days: number;
  due_at: string | null;
};
type StatsRow = {
  xp: number;
  run: number;
  best_run: number;
  streak_days: number;
  last_goal_date: string | null;
  last_active_date: string | null;
  display_name: string | null;
};
type AttemptRow = {
  id: number;
  kind: AttemptKind;
  module_id: string | null;
  started_at: number;
  completed_at: number | null;
  score: number;
  total_questions: number;
  duration_seconds: number;
  xp_earned: number;
  level_before: number | null;
  level_after: number | null;
};

const STATE_COLUMNS =
  'question_id, streak_correct, last_correct, seen_count, wrong_count, last_answered_at, interval_days, due_at';

function rowToState(r: StateRow): QuestionState {
  return {
    streakCorrect: r.streak_correct,
    lastCorrect: r.last_correct == null ? null : r.last_correct === 1,
    seenCount: r.seen_count,
    wrongCount: r.wrong_count,
    lastAnsweredAt: r.last_answered_at,
    intervalDays: r.interval_days,
    dueAt: r.due_at,
  };
}

const uniq = (ids: string[]) => Array.from(new Set(ids));

// ------------------------------------------------------------------ połączenie

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let enrolled: string[] = [];

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA foreign_keys = ON');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  try {
    const sql = migrationSql(row?.user_version);
    if (sql) await db.withTransactionAsync(() => db.execAsync(sql));
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
  await db.runAsync('INSERT OR IGNORE INTO user_stats (id, created_at) VALUES (1, ?)', [Date.now()]);
  const rows = await db.getAllAsync<{ course_id: string }>('SELECT course_id FROM enrollments ORDER BY enrolled_at');
  enrolled = rows.map((r) => r.course_id);
  return db;
}

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

/** Otwiera user.db bez resetowania wcześniejszych wersji i wczytuje zapisane kursy. */
export async function initUserDb(): Promise<void> {
  await getDb();
}

// Zapisy idą jedną kolejką: błąd jednego nie blokuje kolejnych (USER_DB_CONTRACT.md §8).
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

// ------------------------------------------------------------------ odczyty

function toStats(r: StatsRow, now: Date): UserStats {
  const lv = levelFromXp(r.xp);
  return {
    xp: r.xp,
    level: lv.level,
    xpIntoLevel: lv.xpIntoLevel,
    xpPerLevel: lv.xpPerLevel,
    run: r.run,
    bestRun: r.best_run,
    streakDays: effectiveStreakDays(r.streak_days, r.last_goal_date, now),
    lastGoalDate: r.last_goal_date,
    lastActiveDate: r.last_active_date,
    displayName: r.display_name,
  };
}

const STATS_SQL = 'SELECT xp, run, best_run, streak_days, last_goal_date, last_active_date, display_name FROM user_stats WHERE id = 1';

/** Statystyki użytkownika: XP, poziom, serie i passa dni na chwilę `now`. */
export async function getStats(now: Date = new Date()): Promise<UserStats> {
  const db = await getDb();
  const row = await db.getFirstAsync<StatsRow>(STATS_SQL);
  if (!row) throw new Error('user.db: brak wiersza user_stats');
  return toStats(row, now);
}

/** Zapisane kursy — synchronicznie z pamięci (referencja zmienia się tylko po zmianie zapisu). */
export function getEnrolledIds(): string[] {
  return enrolled;
}

/** Stany SRS podanych pytań; pytania bez stanu (niewidziane) nie występują w mapie. */
export async function getStates(ids: string[]): Promise<Map<string, QuestionState>> {
  const u = uniq(ids);
  const out = new Map<string, QuestionState>();
  if (u.length === 0) return out;
  const db = await getDb();
  const rows = await db.getAllAsync<StateRow>(
    `SELECT ${STATE_COLUMNS} FROM question_state WHERE question_id IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(u)],
  );
  for (const r of rows) out.set(r.question_id, rowToState(r));
  return out;
}

/** Dokładnie jeden Candidate na każde unikalne id z wejścia, w kolejności wejścia (niewidziane: seen = false). */
export async function getChallengeCandidates(ids: string[]): Promise<Candidate[]> {
  const u = uniq(ids);
  const states = await getStates(u);
  return u.map((id) => {
    const s = states.get(id);
    return {
      id,
      seen: s != null,
      lastAnsweredAt: s?.lastAnsweredAt ?? null,
      dueAt: s?.dueAt ?? null,
      streakCorrect: s?.streakCorrect ?? 0,
    };
  });
}

/** Widziane pytania z terminem <= dziś, od najbardziej zaległych. Niewidziane nie są „due”. */
export async function getDueReviews(ids: string[], limit: number, today: string = dayKey(new Date())): Promise<string[]> {
  const u = uniq(ids);
  if (u.length === 0 || limit <= 0) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<{ question_id: string }>(
    `SELECT question_id FROM question_state
      WHERE question_id IN (SELECT value FROM json_each(?)) AND due_at IS NOT NULL AND due_at <= ?
      ORDER BY due_at ASC, last_answered_at ASC LIMIT ?`,
    [JSON.stringify(u), today, limit],
  );
  return rows.map((r) => r.question_id);
}

/** Liczniki postępu dla unikalnych id: wszystkie, widziane, opanowane i do powtórki na dzień `today`. */
export async function getProgressCounts(ids: string[], today: string = dayKey(new Date())): Promise<ProgressCounts> {
  const u = uniq(ids);
  if (u.length === 0) return { total: 0, seen: 0, mastered: 0, due: 0 };
  const db = await getDb();
  const row = await db.getFirstAsync<{ seen: number | null; mastered: number | null; due: number | null }>(
    `SELECT COUNT(*) AS seen,
            SUM(CASE WHEN streak_correct >= ? THEN 1 ELSE 0 END) AS mastered,
            SUM(CASE WHEN due_at IS NOT NULL AND due_at <= ? THEN 1 ELSE 0 END) AS due
       FROM question_state WHERE question_id IN (SELECT value FROM json_each(?))`,
    [MASTERED_STREAK, today, JSON.stringify(u)],
  );
  if (row?.seen == null) throw new Error('user.db: brak liczników postępu');
  return { total: u.length, seen: row.seen, mastered: row.mastered ?? 0, due: row.due ?? 0 };
}

/** Najlepszy wynik (%) pełnych, zamkniętych lekcji per moduł; moduły bez takiej lekcji nie występują w wyniku. */
export async function getBestPercents(moduleIds: string[]): Promise<Map<string, number>> {
  const u = uniq(moduleIds);
  const out = new Map<string, number>();
  if (u.length === 0) return out;
  const db = await getDb();
  const rows = await db.getAllAsync<{ module_id: string; best: number }>(
    `SELECT module_id, MAX(score * 100.0 / total_questions) AS best
       FROM quiz_attempts
      WHERE kind = 'lesson' AND completed_at IS NOT NULL AND total_questions >= ?
        AND module_id IN (SELECT value FROM json_each(?))
      GROUP BY module_id`,
    [BEST_MIN_QUESTIONS, JSON.stringify(u)],
  );
  for (const r of rows) out.set(r.module_id, Math.round(r.best));
  return out;
}

// ------------------------------------------------------------------ zapisy

/** Zapisuje kurs (`on` = true) lub usuwa zapis i odświeża listę w pamięci. */
export function setEnrolled(courseId: string, on: boolean): Promise<void> {
  return serial(async () => {
    const db = await getDb();
    if (on) {
      await db.runAsync('INSERT INTO enrollments (course_id, enrolled_at) VALUES (?, ?) ON CONFLICT(course_id) DO NOTHING', [courseId, Date.now()]);
      if (!enrolled.includes(courseId)) enrolled = [...enrolled, courseId];
    } else {
      await db.runAsync('DELETE FROM enrollments WHERE course_id = ?', [courseId]);
      enrolled = enrolled.filter(id => id !== courseId);
    }
    bump();
  });
}

/** Rozpoczyna próbę (wiersz w quiz_attempts). @returns id nowej próby */
export function startAttempt(input: { kind: AttemptKind; moduleId: string | null; now?: Date }): Promise<number> {
  return serial(async () => {
    const db = await getDb();
    const res = await db.runAsync('INSERT INTO quiz_attempts (kind, module_id, started_at) VALUES (?, ?, ?)', [
      input.kind,
      input.moduleId,
      (input.now ?? new Date()).getTime(),
    ]);
    return res.lastInsertRowId;
  });
}

/**
 * Cały egzamin albo jedna odpowiedź z lekcji. Błąd dowolnej odpowiedzi wycofuje także XP i SRS.
 * Egzamin bez `record` nie zapisuje wybranych opcji (chosen_options = []); z `record` zapisuje też przebieg w exam_records.
 */
export function recordAnswers(inputs: AnswerInput[], expectedExamSize?: number, record?: ExamRecordInput) {
  return serial(async () => {
    const db = await getDb();
    const results: AnswerResult[] = [];
    let summary: AttemptSummary | undefined;

    await db.withTransactionAsync(async () => {
      if (!inputs.length) throw new Error('recordAnswers: brak odpowiedzi');
      const attemptId = inputs[0].attemptId;
      const attempt = await db.getFirstAsync<{ kind: AttemptKind; completed_at: number | null }>('SELECT kind, completed_at FROM quiz_attempts WHERE id = ?', [attemptId]);
      if (!attempt || attempt.completed_at != null) throw new Error(`recordAnswers: brak otwartej próby ${attemptId}`);
      const exam = attempt.kind === 'exam';
      if (exam && inputs.length !== expectedExamSize) throw new Error('recordAnswers: niekompletny egzamin');
      if (record && (!exam || record.questions.map((q) => q.id).join('\n') !== inputs.map((i) => i.questionId).join('\n'))) {
        throw new Error('recordAnswers: przebieg nie pasuje do egzaminu');
      }
      const saved = await db.getAllAsync<{ question_id: string }>('SELECT question_id FROM answer_log WHERE attempt_id = ?', [attemptId]);
      const seen = new Set(saved.map(row => row.question_id));
      for (const input of inputs) {
        if (input.attemptId !== attemptId) throw new Error('recordAnswers: różne próby');
        if (seen.has(input.questionId)) throw new Error('recordAnswers: powtórzona odpowiedź');
        seen.add(input.questionId);
        results.push(await writeAnswer(input, !exam || !!record));
      }
      if (exam) {
        const now = new Date();
        summary = await closeAttempt(db, attemptId, now, expectedExamSize);
        if (record) await writeExamRecord(db, attemptId, record, now.getTime());
      }
    });

    // Po COMMIT błąd subskrybenta nie może spowodować ponownego zapisu.
    try {
      bump();
    } catch (error) {
      console.error(error);
    }
    return { results, summary };

    async function writeAnswer(input: AnswerInput, keepChoices: boolean): Promise<AnswerResult> {
      const now = input.now ?? new Date();
      const today = dayKey(now);
      const prevRow = await db.getFirstAsync<StateRow>(`SELECT ${STATE_COLUMNS} FROM question_state WHERE question_id = ?`, [input.questionId]);
      const prev = prevRow ? rowToState(prevRow) : EMPTY_STATE;
      const next = applyAnswer(prev, input.correct, now);
      const scheduleChanged = !(prev.lastAnsweredAt != null && dayKey(new Date(prev.lastAnsweredAt)) === today);

      await db.runAsync(
        `INSERT INTO question_state (question_id, streak_correct, last_correct, seen_count, wrong_count, wrong_choice, last_answered_at, interval_days, due_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(question_id) DO UPDATE SET
           streak_correct = excluded.streak_correct, last_correct = excluded.last_correct, seen_count = excluded.seen_count,
           wrong_count = excluded.wrong_count, wrong_choice = MAX(question_state.wrong_choice, excluded.wrong_choice),
           last_answered_at = excluded.last_answered_at, interval_days = excluded.interval_days,
           due_at = excluded.due_at, updated_at = excluded.updated_at`,
        [input.questionId, next.streakCorrect, next.lastCorrect ? 1 : 0, next.seenCount, next.wrongCount,
          !input.correct && input.chosen.length > 0 ? 1 : 0, next.lastAnsweredAt, next.intervalDays, next.dueAt, now.getTime()],
      );

      const stats = await db.getFirstAsync<StatsRow>(STATS_SQL);
      if (!stats) throw new Error('user.db: brak wiersza user_stats');
      const xpGained = xpForAnswer(input.correct);
      const xp = stats.xp + xpGained;
      const run = input.correct ? stats.run + 1 : 0;
      const bestRun = Math.max(stats.best_run, run);
      await db.runAsync('UPDATE user_stats SET xp = ?, run = ?, best_run = ?, last_active_date = ? WHERE id = 1', [xp, run, bestRun, today]);

      await db.runAsync(
        'INSERT INTO answer_log (attempt_id, question_id, module_id, is_correct, chosen_options, answered_at, xp) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [input.attemptId, input.questionId, input.moduleId, input.correct ? 1 : 0, keepChoices ? JSON.stringify(input.chosen) : '[]', now.getTime(), xpGained],
      );
      await db.runAsync('INSERT INTO daily_xp (date, xp) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET xp = xp + excluded.xp', [today, xpGained]);

      return {
        xpGained,
        xp,
        level: levelFromXp(xp).level,
        leveledUp: levelFromXp(xp).level > levelFromXp(stats.xp).level,
        run,
        bestRun,
        mastered: isMastered(next),
        justMastered: !isMastered(prev) && isMastered(next),
        scheduleChanged,
        intervalDays: next.intervalDays,
        dueAt: next.dueAt as string,
        nextReviewInDays: daysBetween(today, next.dueAt as string),
      };
    }
  });
}

/** Idempotentna: pierwsze wywołanie zamyka próbę i zapisuje wynik, kolejne zwracają ten sam wynik. */
export function completeAttempt(attemptId: number, now: Date = new Date()): Promise<AttemptSummary> {
  return serial(async () => {
    const db = await getDb();
    let summary!: AttemptSummary;
    await db.withTransactionAsync(async () => {
      summary = await closeAttempt(db, attemptId, now);
    });
    bump();
    return summary;
  });
}

async function closeAttempt(db: SQLite.SQLiteDatabase, attemptId: number, now: Date, expectedExamSize?: number): Promise<AttemptSummary> {
  let goalJustCompleted = false;
  const a = await db.getFirstAsync<AttemptRow>(
    `SELECT id, kind, module_id, started_at, completed_at, score, total_questions, duration_seconds, xp_earned, level_before, level_after
       FROM quiz_attempts WHERE id = ?`,
    [attemptId],
  );
  if (!a) throw new Error(`completeAttempt: próba ${attemptId} nie istnieje`);

  let total = a.total_questions;
  let correct = a.score;
  let xpEarned = a.xp_earned;
  let durationSeconds = a.duration_seconds;
  let levelBefore = a.level_before ?? 1;
  let levelAfter = a.level_after ?? 1;

  if (a.completed_at == null) {
    const agg = await db.getFirstAsync<{ total: number; questions: number; correct: number | null; xp: number | null }>(
      'SELECT COUNT(*) AS total, COUNT(DISTINCT question_id) AS questions, SUM(is_correct) AS correct, SUM(xp) AS xp FROM answer_log WHERE attempt_id = ?',
      [attemptId],
    );
    const stats = await db.getFirstAsync<StatsRow>(STATS_SQL);
    if (!agg || !stats) throw new Error('completeAttempt: brak statystyk próby lub użytkownika');
    total = agg.total;
    if (a.kind === 'exam' && (!total || total !== expectedExamSize || agg.questions !== total)) {
      throw new Error('completeAttempt: niekompletny zapis egzaminu');
    }
    correct = agg.correct ?? 0;
    xpEarned = agg.xp ?? 0;
    durationSeconds = Math.max(0, Math.round((now.getTime() - a.started_at) / 1000));
    levelAfter = levelFromXp(stats.xp).level;
    levelBefore = levelFromXp(Math.max(0, stats.xp - xpEarned)).level;
    await db.runAsync(
      `UPDATE quiz_attempts SET completed_at = ?, score = ?, total_questions = ?, duration_seconds = ?, xp_earned = ?, level_before = ?, level_after = ?
        WHERE id = ?`,
      [now.getTime(), correct, total, durationSeconds, xpEarned, levelBefore, levelAfter, attemptId],
    );

    // Cel dzienny: wykonany po zamknięciu próby => pierwszy raz tego dnia przedłuża passę (dni z wykonanym celem).
    const goal = await readDailyGoal(db, now);
    if (goal.completed && stats.last_goal_date !== dayKey(now)) {
      const next = nextStreakDays(stats.streak_days, stats.last_goal_date, now);
      await db.runAsync('UPDATE user_stats SET streak_days = ?, last_goal_date = ? WHERE id = 1', [next.streakDays, dayKey(now)]);
      goalJustCompleted = true;
    }
  }

  return {
    attemptId,
    kind: a.kind,
    moduleId: a.module_id,
    total,
    correct,
    percent: total > 0 ? Math.round((correct / total) * 100) : 0,
    xpEarned,
    durationSeconds,
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
    goalJustCompleted,
  };
}

async function writeExamRecord(db: SQLite.SQLiteDatabase, attemptId: number, record: ExamRecordInput, finishedAt: number): Promise<void> {
  const items: ExamRecordItem[] = record.questions.map((q) => ({ id: q.id, moduleId: q.moduleId, options: q.options, selected: q.selected, correct: q.correct }));
  await db.runAsync(
    `INSERT INTO exam_records (attempt_id, course_id, content_version, started_at, finished_at, question_order, items, skipped)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      attemptId,
      record.courseId,
      record.contentVersion,
      record.startedAt,
      finishedAt,
      JSON.stringify(items.map((q) => q.id)),
      JSON.stringify(items),
      JSON.stringify(items.filter((q) => q.selected.length === 0).map((q) => q.id)),
    ],
  );
}

type ExamRecordRow = {
  attempt_id: number; course_id: string; content_version: string; started_at: number; finished_at: number;
  question_order: string; items: string; skipped: string; score: number; total_questions: number;
};

/** Zapisane egzaminy (wszystkie albo jednego kursu), od najstarszego. */
export async function getExamRecords(courseId?: string): Promise<ExamRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ExamRecordRow>(
    `SELECT r.attempt_id, r.course_id, r.content_version, r.started_at, r.finished_at, r.question_order, r.items, r.skipped, a.score, a.total_questions
       FROM exam_records r JOIN quiz_attempts a ON a.id = r.attempt_id
      WHERE ? IS NULL OR r.course_id = ?
      ORDER BY r.finished_at, r.id`,
    [courseId ?? null, courseId ?? null],
  );
  return rows.map((r) => ({
    attemptId: r.attempt_id,
    courseId: r.course_id,
    contentVersion: r.content_version,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    questionOrder: JSON.parse(r.question_order),
    questions: JSON.parse(r.items),
    skipped: JSON.parse(r.skipped),
    score: r.score,
    total: r.total_questions,
  }));
}

/** Unikalne id pytań pominiętych (bez wyboru) w zapisanych egzaminach kursu. */
export async function getSkippedInExams(courseId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT DISTINCT s.value AS id FROM exam_records r, json_each(r.skipped) s WHERE r.course_id = ?',
    [courseId],
  );
  return rows.map((r) => r.id);
}

/** Błędny wybór choć raz. Pominięcie obniża wynik, ale samo nie dodaje pytania do fiszek z błędami. */
export async function getWrongIds(ids: string[]): Promise<string[]> {
  const u = uniq(ids);
  if (u.length === 0) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<{ question_id: string }>(
    'SELECT question_id FROM question_state WHERE wrong_choice = 1 AND question_id IN (SELECT value FROM json_each(?))',
    [JSON.stringify(u)],
  );
  return rows.map((r) => r.question_id);
}

/** Czyści postępy; zapisane kursy zostają. */
export function resetUserData(): Promise<void> {
  return serial(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM exam_records');
      await db.runAsync('DELETE FROM answer_log');
      await db.runAsync('DELETE FROM quiz_attempts');
      await db.runAsync('DELETE FROM question_state');
      await db.runAsync('DELETE FROM daily_xp');
      await db.runAsync('UPDATE user_stats SET xp = 0, run = 0, best_run = 0, streak_days = 0, last_goal_date = NULL, last_active_date = NULL WHERE id = 1');
    });
    bump();
  });
}

// ------------------------------------------------------------------ cel dzienny, profil, ustawienia

const GOAL_KINDS_SQL = "('lesson', 'challenge', 'review')";

async function readDailyGoal(db: SQLite.SQLiteDatabase, now: Date): Promise<DailyGoal> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'dailyGoal'");
  const target = Math.min(3, Math.max(1, Number(row?.value) || 1));
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const rows = await db.getAllAsync<{ kind: AttemptKind }>(
    `SELECT DISTINCT kind FROM quiz_attempts WHERE completed_at >= ? AND completed_at < ? AND total_questions > 0 AND kind IN ${GOAL_KINDS_SQL}`,
    [start, end],
  );
  const done = rows.map((r) => r.kind);
  const remaining = Math.max(0, target - done.length);
  return { target, done, remaining, completed: remaining === 0 };
}

/** Cel dzienny liczony z zamkniętych prób dzisiejszego dnia (nie wymaga osobnej tabeli; historia = quiz_attempts). */
export async function getDailyGoal(now: Date = new Date()): Promise<DailyGoal> {
  return readDailyGoal(await getDb(), now);
}

/** Liczniki do profilu: pytania widziane, opanowane i liczba zamkniętych niepustych prób. */
export async function getGlobalCounts(): Promise<GlobalCounts> {
  const db = await getDb();
  const s = await db.getFirstAsync<{ seen: number; mastered: number | null }>(
    'SELECT COUNT(*) AS seen, SUM(CASE WHEN streak_correct >= ? THEN 1 ELSE 0 END) AS mastered FROM question_state',
    [MASTERED_STREAK],
  );
  const a = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM quiz_attempts WHERE completed_at IS NOT NULL AND total_questions > 0');
  return { seen: s?.seen ?? 0, mastered: s?.mastered ?? 0, attempts: a?.n ?? 0 };
}

/** Zapisuje nazwę wyświetlaną (przycięta, maks. 24 znaki; pusta = NULL). */
export function setDisplayName(name: string): Promise<void> {
  return serial(async () => {
    const db = await getDb();
    const clean = name.trim().slice(0, 24);
    await db.runAsync('UPDATE user_stats SET display_name = ? WHERE id = 1', [clean || null]);
    bump();
  });
}

/** Wszystkie zapisane ustawienia jako tekst (parsowanie i wartości domyślne po stronie `lib/settings`). */
export async function getAllSettings(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** Zapisuje (upsert) podane klucze ustawień w jednej transakcji. */
export function saveSettings(patch: Record<string, string>): Promise<void> {
  return serial(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const [key, value] of Object.entries(patch)) {
        await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
      }
    });
    bump(); // zmiana celu dziennego wpływa na widoki Startu
  });
}

/** Usuwa wszystkie zapisane ustawienia. */
export function clearSettings(): Promise<void> {
  return serial(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM settings');
    bump();
  });
}
