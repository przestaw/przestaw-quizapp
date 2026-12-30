// Fasada nauki — JEDYNE API nauki dla ekranów i jedyne miejsce, które zna jednocześnie content.db i user.db.
// Kontrakt: USER_DB_CONTRACT.md §4. Ekrany nie liczą SRS/XP/passy/„due” — dostają gotowe widoki.
import { useEffect, useState } from 'react';
import * as content from '../db/repo';
import { CONTENT_VERSION, getContentDb } from '../db/content';
import type { Course, ExamConfig, GlossaryTerm, Question, QuizModule, Rank } from '../db/types';
import { setTextOverrides, tNow } from '../i18n';
import { getSettings, updateSettings } from '../lib/settings';
import { getEnrolledIds, type AnswerResult, type AttemptKind, type AttemptSummary, type DailyGoal, type GlobalCounts, type ProgressCounts, type UserStats } from '../user/repo';
import * as user from '../user/repo';
import { coachLog, type CoachLog } from './coach';
import { buildMatcher, type Matcher } from './glossary';
import { revealedOptionIds, shuffleOptions } from './options';
export { canRevealAnswer } from './options';

export { segmentGlossaryText } from './glossary';
export type { GlossaryTerm } from '../db/types';
import { weightedSample } from '../user/ares';
import { useUserDataVersion } from '../user/events';
import { dayKey, isDue } from '../user/srs';
import { moduleBadge, srsBalance, type ModuleBadge, type SrsBalanceItem } from '../user/summary';
import { examPassed, pickExam } from './exam';
import { rankForLevel } from '../user/xp';

export { useUserDataVersion } from '../user/events';
export { initUserDb } from '../user/repo';
export { isCorrect } from '../db/repo';
import * as examQueue from './examQueue';
export { examQueue };
export type { ExamAnswer, ExamQueueState } from './examQueue';
export type { AnswerResult, AttemptSummary, DailyGoal, GlobalCounts, ProgressCounts, UserStats } from '../user/repo';
export type { CoachLog, CoachSituation, CoachState } from './coach';
export type { ModuleBadge, SrsBalanceItem } from '../user/summary';

/** Id trasy sesji wyzwania (opcjonalnie `challenge:<courseId>`). */
export const CHALLENGE_ROUTE = 'challenge';
/** Id trasy sesji powtórki. */
export const REVIEW_ROUTE = 'review';
/** Prefiks trasy egzaminu (`exam:<courseId>`). */
export const EXAM_ROUTE = 'exam';
export type { ExamConfig, TheoryLink } from '../db/types';
/** Karty Teorii powiązane z pytaniem — do przycisku „Zobacz w teorii”. */
export const getTheoryLinksForQuestion = (questionId: string) => content.getTheoryLinksForQuestion(questionId);
/** Drzewo Teorii (działy, karty, opcje układu) — widoki nie czytają bazy bezpośrednio. */
export const getTheory = content.getTheory;
export { getPanelImages, getSceneImages } from '../db/images';
/** Postacie do wyboru w profilu. */
export const getAvatars = content.getAvatars;
/** Grafiki maskotki: postać -> sytuacja -> id grafiki. */
export const getMascotImageIds = content.getMascotImageIds;

export type SessionKind = Extract<AttemptKind, 'lesson' | 'challenge' | 'review' | 'exam'>;

export type AnswerOutcome = AnswerResult & { correct: boolean };
/** Zapis odpowiedzi w pamięci sesji (nie jest trwały) — źródło „przeglądu błędów” i bilansu SRS na ekranie wyniku. */
export type SessionLogEntry = { question: Question; selected: string[]; outcome: AnswerOutcome };

/** attemptId === null <=> brak pytań (pustej sesji nie zapisujemy). */
export type Session = {
  attemptId: number | null;
  kind: SessionKind;
  moduleId: string | null;
  title: string;
  questions: Question[];
  log: SessionLogEntry[];
  revealedIds?: string[];
  /** Snapshot before this lesson starts; used only for result audio, never for XP/SRS. */
  previousBestPercent?: number | null;
  /** Egzamin: limit czasu (s), próg zaliczenia (%), moduł każdego pytania i tytuły modułów (do wyniku wg modułów). */
  examLimitSec?: number;
  examPassPercent?: number;
  moduleOf?: Record<string, string>;
  moduleTitles?: Record<string, string>;
  /** Egzamin: kurs i chwila losowania (do zapisanego przebiegu, ustawienie saveExams). */
  courseId?: string;
  startedAt?: number;
};

export type SessionResult = {
  summary: AttemptSummary;
  stats: StatsView;
  rankBefore: string | null;
  rankAfter: string | null;
  rankChanged: boolean;
  strengthened: number; // pytania poprawne w tej próbie
  newlyMastered: number;
  srsBalance: SrsBalanceItem[];
  mistakes: { question: Question; selected: string[] }[];
  exam?: ExamResult;
  revealedCount: number;
};

export type ExamResult = { passed: boolean; correct: number; total: number; answered: number; percent: number; passPercent: number; byModule: { moduleId: string; title: string; correct: number; total: number }[] };

export type HomeCourse = { course: Course; counts: ProgressCounts };
export type CoachView = CoachLog & { params: { dueCount: number; streakDays: number; goalRemaining: number; courseName: string } };
/** Statystyki użytkownika z rangą (progi rang z bazy treści; null = brak rang). */
export type StatsView = UserStats & { rankId: string | null };
export type HomeSummary = { stats: StatsView; courses: HomeCourse[]; totals: ProgressCounts; dueCount: number; goal: DailyGoal; coach: CoachView };
export type Profile = { stats: StatsView; counts: GlobalCounts; goal: DailyGoal };
/** Ekran zasad egzaminu: liczba pytań, którą faktycznie wylosujemy, czas i próg. */
export type ExamInfo = ExamConfig;
export type CourseListItem = { course: Course; enrolled: boolean };
export type ModuleView = { module: QuizModule; counts: ProgressCounts; bestPercent: number | null; badge: ModuleBadge | null };
export type CourseView = { course: Course | undefined; enrolled: boolean; modules: ModuleView[]; dueCount: number };

// ------------------------------------------------------------------ pomocnicze

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const unionOf = (byKey: Record<string, string[]>) => Array.from(new Set(Object.values(byKey).flat()));

let ranksCache: Promise<Rank[]> | null = null;
/** Progi rang z bazy treści (w pamięci do końca sesji). */
function ranks(): Promise<Rank[]> {
  ranksCache ??= content.getRanks().catch((e) => {
    ranksCache = null;
    throw e;
  });
  return ranksCache;
}

/** Statystyki z user.db uzupełnione o rangę z progów w bazie treści. */
async function statsView(): Promise<StatsView> {
  const [stats, rs] = await Promise.all([user.getStats(), ranks()]);
  return { ...stats, rankId: rankForLevel(stats.level, rs) };
}

// ------------------------------------------------------------------ start aplikacji

/** Otwiera bazę treści i wczytuje z niej teksty UI zależne od treści (przed pierwszym renderem ekranów). */
export async function initContent(): Promise<void> {
  await getContentDb();
  setTextOverrides(await content.getUiTexts());
}

// ------------------------------------------------------------------ zapisane kursy

/** Zapisane kursy (reaktywnie). */
export function useEnrolled(): string[] {
  useUserDataVersion();
  return getEnrolledIds();
}

/** Zapisuje kurs lub rezygnuje z niego (user.db). */
export const setEnrolled = user.setEnrolled;
/** Czyści postępy użytkownika; zapisane kursy zostają. */
export const resetUserData = user.resetUserData;
/** Statystyki użytkownika z rangą. */
export const getStats = statsView;

// ------------------------------------------------------------------ widoki

/** Widok Startu: statystyki, zapisane kursy z postępem, sumy (unikalne pytania), cel dzienny i karta dnia. */
export async function getHomeSummary(): Promise<HomeSummary> {
  const enrolledIds = getEnrolledIds();
  const [stats, courses, idsByCourse] = await Promise.all([statsView(), content.getCourses(), content.getQuestionIdsByCourses(enrolledIds)]);
  const perCourse = await Promise.all(
    courses
      .filter((c) => enrolledIds.includes(c.id))
      .map(async (course) => ({ course, counts: await user.getProgressCounts(idsByCourse[course.id] ?? []) })),
  );
  // Sumy liczone na zbiorze UNIKALNYCH pytań (pytanie w dwóch kursach liczy się raz).
  const totals = await user.getProgressCounts(unionOf(idsByCourse));
  const goal = await user.getDailyGoal();
  const courseName = perCourse[0]?.course.title ?? null;
  const log = coachLog({
    goalCompleted: goal.completed,
    goalDone: goal.done.length,
    goalRemaining: goal.remaining,
    streakDays: stats.streakDays,
    dueCount: totals.due,
    courseName,
    now: new Date(),
  });
  const coach: CoachView = { ...log, params: { dueCount: totals.due, streakDays: stats.streakDays, goalRemaining: goal.remaining, courseName: courseName ?? '' } };
  return { stats, courses: perCourse, totals, dueCount: totals.due, goal, coach };
}

/** Pierwszy start (brak zapisanej lub nieznana postać): losujemy awatara i zapisujemy wybór. */
export async function ensureAvatar(): Promise<void> {
  const ids = (await content.getAvatars()).map((a) => a.id);
  if (ids.length === 0 || ids.includes(getSettings().avatar)) return;
  updateSettings({ avatar: ids[Math.floor(Math.random() * ids.length)] });
}

/** Widok profilu: statystyki z rangą, liczniki globalne i cel dzienny. */
export async function getProfile(): Promise<Profile> {
  const [stats, counts, goal] = await Promise.all([statsView(), user.getGlobalCounts(), user.getDailyGoal()]);
  return { stats, counts, goal };
}

/** Zapisuje nazwę wyświetlaną (przycięta, maks. 24 znaki; pusta = brak). */
export const setDisplayName = user.setDisplayName;
export { resetSettings } from '../lib/settings';

/** Wszystkie kursy z informacją, czy są zapisane. */
export async function getCourseList(): Promise<CourseListItem[]> {
  const enrolledIds = getEnrolledIds();
  return (await content.getCourses()).map((course) => ({ course, enrolled: enrolledIds.includes(course.id) }));
}

/** Filtr pytań do eksportu: wszystkie, z błędną odpowiedzią choć raz, pominięte w zapisanych egzaminach. */
export type QuestionFilter = 'all' | 'wrong' | 'skipped';
export type { ExamRecord, ExamRecordItem } from '../user/repo';
export const getExamRecords = user.getExamRecords;
export { getImageBytes } from '../db/images';

/** Pytania quizowe kursu do eksportu (np. talia Anki), w kolejności z bazy treści. */
export async function getExportQuestions(courseId: string, filter: QuestionFilter): Promise<Question[]> {
  let ids = (await content.getQuestionIdsByCourses([courseId]))[courseId] ?? [];
  if (filter !== 'all') {
    const keep = new Set(filter === 'wrong' ? await user.getWrongIds(ids) : await user.getSkippedInExams(courseId));
    ids = ids.filter((id) => keep.has(id));
  }
  const out: Question[] = [];
  for (let i = 0; i < ids.length; i += 500) out.push(...(await content.getQuestionsByIds(ids.slice(i, i + 500))));
  return out;
}

/** Widok kursu: moduły z postępem, najlepszym wynikiem i znacznikiem oraz liczba pytań do powtórki w kursie. */
export async function getCourseView(courseId: string): Promise<CourseView> {
  const [course, modules, idsByModule] = await Promise.all([content.getCourse(courseId), content.getModules(courseId), content.getQuestionIdsByModule(courseId)]);
  const best = await user.getBestPercents(modules.map((m) => m.id));
  const views = await Promise.all(
    modules.map(async (module) => {
      const bestPercent = best.get(module.id) ?? null;
      return { module, counts: await user.getProgressCounts(idsByModule[module.id] ?? []), bestPercent, badge: bestPercent == null ? null : moduleBadge(bestPercent) };
    }),
  );
  const courseCounts = await user.getProgressCounts(unionOf(idsByModule));
  return { course, enrolled: getEnrolledIds().includes(courseId), modules: views, dueCount: courseCounts.due };
}

/** Liczba unikalnych pytań do powtórki w zapisanych kursach. */
export async function getDueCount(): Promise<number> {
  const idsByCourse = await content.getQuestionIdsByCourses(getEnrolledIds());
  return (await user.getProgressCounts(unionOf(idsByCourse))).due;
}

// ------------------------------------------------------------------ sesje

async function makeSession(kind: SessionKind, moduleId: string | null, title: string, ids: string[]): Promise<Session> {
  const questions = (await content.getQuestionsByIds(ids, { exam: kind === 'exam' })).map((q) => ({ ...q, options: shuffleOptions(q.options) }));
  if (questions.length === 0) return { attemptId: null, kind, moduleId, title, questions: [], log: [] };
  const attemptId = await user.startAttempt({ kind, moduleId });
  return { attemptId, kind, moduleId, title, questions, log: [] };
}

/**
 * Lekcja: pytania modułu w kolejności priorytetów — do powtórki (najbardziej zaległe), niewidziane, widziane i jeszcze nie do powtórki;
 * bierzemy `lessonSize`, wynik mieszamy.
 */
export async function buildLesson(moduleId: string): Promise<Session> {
  const size = getSettings().lessonSize;
  const [module, ids, best] = await Promise.all([content.getModule(moduleId), content.getModuleQuestionIds(moduleId), user.getBestPercents([moduleId])]);
  const states = await user.getStates(ids);
  const today = dayKey(new Date());

  const due = ids
    .filter((id) => {
      const s = states.get(id);
      return s != null && isDue(s, today);
    })
    .sort((a, b) => ((states.get(a)!.dueAt as string) < (states.get(b)!.dueAt as string) ? -1 : 1));
  const unseen = shuffle(ids.filter((id) => !states.has(id)));
  const rest = shuffle(
    ids.filter((id) => {
      const s = states.get(id);
      return s != null && !isDue(s, today);
    }),
  );
  const picked = shuffle([...due, ...unseen, ...rest].slice(0, size));
  const session = await makeSession('lesson', moduleId, module?.title ?? tNow('quiz.lesson'), picked);
  return { ...session, previousBestPercent: best.get(moduleId) ?? null };
}

/** Wyzwanie: losowanie ważone A-Res z pytań zapisanych kursów (albo jednego kursu). */
export async function buildChallenge(courseId?: string): Promise<Session> {
  const size = getSettings().challengeSize;
  const idsByCourse = await content.getQuestionIdsByCourses(courseId ? [courseId] : getEnrolledIds());
  const candidates = await user.getChallengeCandidates(unionOf(idsByCourse));
  const picked = weightedSample(candidates, size, Date.now()).map((c) => c.id);
  return makeSession('challenge', null, tNow('quiz.challenge'), picked);
}

/** Powtórka: pytania z terminem <= dziś w zapisanych kursach, od najbardziej zaległych. */
export async function buildReview(): Promise<Session> {
  const size = getSettings().challengeSize;
  const idsByCourse = await content.getQuestionIdsByCourses(getEnrolledIds());
  const ids = await user.getDueReviews(unionOf(idsByCourse), size);
  return makeSession('review', null, tNow('quiz.review'), ids);
}

/**
 * Zasady egzaminu kursu do ekranu startowego.
 * @returns konfiguracja z bazy z liczbą pytań przyciętą do puli kursu; null = kurs bez egzaminu
 */
export async function getExamInfo(courseId: string): Promise<ExamInfo | null> {
  const [course, byModule] = await Promise.all([content.getCourse(courseId), content.getQuestionIdsByModule(courseId)]);
  if (!course?.exam) return null;
  return { ...course.exam, questions: Math.min(course.exam.questions, unionOf(byModule).length) };
}

/** Egzamin kursu: pytania rozłożone na moduły (`exam.ts`), bez podpowiedzi do końca, z limitem czasu; kurs bez egzaminu = pusta sesja. */
export async function buildExam(courseId: string): Promise<Session> {
  const [course, modules, idsByModule] = await Promise.all([content.getCourse(courseId), content.getModules(courseId), content.getQuestionIdsByModule(courseId)]);
  const exam = course?.exam;
  if (!exam) return { attemptId: null, kind: 'exam', moduleId: null, title: tNow('quiz.exam'), questions: [], log: [] };
  const picks = pickExam(
    modules.map((m) => ({ moduleId: m.id, ids: idsByModule[m.id] ?? [] })),
    exam.questions,
  );
  const session = await makeSession('exam', null, tNow('quiz.exam'), picks.map((p) => p.questionId));
  if (session.attemptId == null) return session;
  const moduleOf = Object.fromEntries(picks.map((p) => [p.questionId, p.moduleId]));
  const moduleTitles = Object.fromEntries(modules.map((m) => [m.id, m.title]));
  const order = new Map(picks.map((p, i) => [p.questionId, i]));
  session.questions.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { ...session, examLimitSec: exam.minutes * 60, examPassPercent: exam.passPercent, moduleOf, moduleTitles, courseId, startedAt: Date.now() };
}

/** `review` | `challenge` | `challenge:<courseId>` | `<moduleId>`. */
export function openSession(routeId: string): Promise<Session> {
  if (routeId.startsWith(`${EXAM_ROUTE}:`)) return buildExam(routeId.slice(EXAM_ROUTE.length + 1));
  if (routeId === REVIEW_ROUTE) return buildReview();
  if (routeId === CHALLENGE_ROUTE) return buildChallenge();
  if (routeId.startsWith(`${CHALLENGE_ROUTE}:`)) return buildChallenge(routeId.slice(CHALLENGE_ROUTE.length + 1));
  return buildLesson(routeId);
}

/** Ocenia i zapisuje odpowiedź (SRS, XP) oraz dopisuje ją do dziennika sesji; pusta sesja lub odkryte pytanie → błąd. */
export async function answerQuestion(session: Session, question: Question, selected: string[]): Promise<AnswerOutcome> {
  if (session.kind === 'exam') throw new Error('answerQuestion: egzamin wymaga kompletu odpowiedzi');
  if (session.revealedIds?.includes(question.id)) throw new Error('answerQuestion: odkryta odpowiedź nie może być oceniona');
  const { entries } = await saveAnswers(session, [{ question, selected }]);
  return entries[0].outcome;
}

async function saveAnswers(session: Session, answers: { question: Question; selected: string[] }[], record?: user.ExamRecordInput) {
  const { attemptId } = session;
  if (attemptId == null) throw new Error('saveAnswers: sesja bez próby');
  const inputs = answers.map(({ question, selected }) => ({
    attemptId,
    questionId: question.id,
    moduleId: session.moduleOf?.[question.id] ?? session.moduleId,
    correct: selected.length > 0 && content.isCorrect(question, selected),
    chosen: selected,
  }));
  const { results, summary } = await user.recordAnswers(inputs, session.kind === 'exam' ? session.questions.length : undefined, record);
  const entries = answers.map((answer, i) => ({ ...answer, outcome: { ...results[i], correct: inputs[i].correct } }));
  session.log.push(...entries);
  return { entries, summary };
}

/** Odkrycie jest lokalne: bez answer_log, XP, SRS i dat aktywności pytania. */
export function revealQuestion(session: Session, question: Question): string[] {
  const ids = revealedOptionIds(session.kind, question.options);
  if (!session.questions.some((q) => q.id === question.id) || session.log.some((e) => e.question.id === question.id)) {
    throw new Error('revealQuestion: pytanie spoza sesji lub już ocenione');
  }
  session.revealedIds ??= [];
  if (!session.revealedIds.includes(question.id)) session.revealedIds.push(question.id);
  return ids;
}

/** Przebieg egzaminu do user.db tylko przy włączonym saveExams; opcje w kolejności pokazanej na ekranie. */
function examRecord(session: Session, answers: { question: Question; selected: string[] }[]): user.ExamRecordInput | undefined {
  if (!getSettings().saveExams || !session.courseId) return undefined;
  return {
    courseId: session.courseId,
    contentVersion: CONTENT_VERSION,
    startedAt: session.startedAt ?? Date.now(),
    questions: answers.map(({ question, selected }) => ({
      id: question.id,
      moduleId: session.moduleOf?.[question.id] ?? null,
      options: question.options.map((o) => o.id),
      selected,
      correct: question.options.filter((o) => o.correct).map((o) => o.id),
    })),
  };
}

/** Zamyka próbę i składa wynik do ekranu „Knowledge Strengthened” (rangi, bilans SRS, przegląd błędów). */
export async function finishSession(session: Session, answers?: examQueue.ExamAnswer[]): Promise<SessionResult | null> {
  if (session.attemptId == null) return null;
  let summary: AttemptSummary;
  // Po błędzie odczytu wyniku nie powtarzamy zatwierdzonej transakcji.
  if (session.kind === 'exam' && !session.log.length) {
    if (!answers || answers.length !== session.questions.length || session.questions.some((q, i) => q.id !== answers[i].questionId)) {
      throw new Error('finishSession: niekompletna kolejka egzaminu');
    }
    const selected = session.questions.map((question, i) => ({ question, selected: answers[i].optionIds }));
    const saved = await saveAnswers(session, selected, examRecord(session, selected));
    if (!saved.summary) throw new Error('finishSession: brak wyniku egzaminu');
    summary = saved.summary;
  } else {
    summary = await user.completeAttempt(session.attemptId);
  }
  const [stats, rs] = await Promise.all([statsView(), ranks()]);
  const rankBefore = rankForLevel(summary.levelBefore, rs);
  const rankAfter = rankForLevel(summary.levelAfter, rs);
  let exam: ExamResult | undefined;
  if (session.kind === 'exam') {
    const passPercent = session.examPassPercent ?? 100;
    const total = session.questions.length;
    const correct = session.log.filter((e) => e.outcome.correct).length;
    const byId = new Map(session.log.map((e) => [e.question.id, e.outcome.correct]));
    const mods = new Map<string, { correct: number; total: number }>();
    for (const q of session.questions) {
      const id = session.moduleOf?.[q.id] ?? '';
      const m = mods.get(id) ?? { correct: 0, total: 0 };
      m.total++;
      if (byId.get(q.id)) m.correct++;
      mods.set(id, m);
    }
    exam = {
      passed: examPassed(correct, total, passPercent),
      correct,
      total,
      answered: session.log.filter((e) => e.selected.length > 0).length,
      percent: total ? Math.round((correct / total) * 100) : 0,
      passPercent,
      byModule: Array.from(mods, ([moduleId, m]) => ({ moduleId, title: session.moduleTitles?.[moduleId] ?? '', ...m })),
    };
  }
  return {
    revealedCount: session.revealedIds?.length ?? 0,
    exam,
    summary,
    stats,
    rankBefore,
    rankAfter,
    rankChanged: rankBefore !== rankAfter,
    strengthened: summary.correct,
    newlyMastered: session.log.filter((e) => e.outcome.justMastered).length,
    srsBalance: srsBalance(session.log.map((e) => e.outcome.nextReviewInDays)),
    mistakes: session.log.filter((e) => !e.outcome.correct).map((e) => ({ question: e.question, selected: e.selected })),
  };
}

// ------------------------------------------------------------------ słownik terminów

export type GlossaryData = { matcher: Matcher; byId: Map<string, GlossaryTerm> };

const glossaryCache = new Map<string, Promise<GlossaryData>>();

/** Słownik dla języka (z cache); dla języka bez definicji `matcher` = null i tekst nie jest wyróżniany. */
export function loadGlossary(lang: string): Promise<GlossaryData> {
  let p = glossaryCache.get(lang);
  if (!p) {
    p = content.getGlossary(lang).then((terms) => ({ matcher: buildMatcher(terms, lang), byId: new Map(terms.map((t) => [t.id, t])) }));
    p.catch(() => glossaryCache.delete(lang));
    glossaryCache.set(lang, p);
  }
  return p;
}

/** Hook: słownik dla języka (null = brak języka lub jeszcze niewczytany). */
export function useGlossary(lang: string | null): GlossaryData | null {
  const [data, setData] = useState<GlossaryData | null>(null);
  useEffect(() => {
    let alive = true;
    if (!lang) {
      setData(null);
      return;
    }
    loadGlossary(lang)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [lang]);
  return data;
}
