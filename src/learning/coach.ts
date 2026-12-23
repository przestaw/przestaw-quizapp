// Funkcje CZYSTE: stan karty dnia na Starcie. Reguły: GAMIFICATION_DESIGN.md §10.1.
// Bez importów — czas i dane wejściowe dostarcza fasada. Teksty (`coach.<sytuacja>`) i grafika maskotki
// (sytuacja -> poza) pochodzą z bazy treści; tu wybieramy wyłącznie sytuację.

export type CoachState = 'goal_complete' | 'streak_at_risk' | 'review_due' | 'daily_goal' | 'resume' | 'streak' | 'general';
/** Sytuacja karty dnia: stan albo jego wariant; `greet` = stan ogólny (sentencja dnia). */
export type CoachSituation = Exclude<CoachState, 'general'> | 'goal_complete_alt' | 'greet';

/** Od tej godziny (lokalnej) niedokończony dzień z trwającą passą uznajemy za zagrożony. */
export const STREAK_RISK_HOUR = 18;

export type CoachInput = {
  goalCompleted: boolean;
  goalDone: number; // ile rodzajów ćwiczeń z celu dziennego już wykonano
  goalRemaining: number; // ile jeszcze brakuje (0 gdy cel wykonany)
  streakDays: number;
  dueCount: number;
  courseName: string | null; // pierwszy zapisany kurs — do „Kontynuuj naukę”
  now: Date;
};

export type CoachLog = {
  state: CoachState;
  situation: CoachSituation;
  /** Skrót dnia: wybór sentencji (`dayHash % liczba sentencji`) stały w ciągu dnia. */
  dayHash: number;
};

/** Deterministyczny skrót daty (YYYY-MM-DD) — ta sama sentencja i wariant przez cały dzień. */
export function hashDate(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function localDayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Hierarchia stanów (od najwyższego priorytetu): cel wykonany → passa zagrożona → powtórki → postęp w celu dziennym →
 * wznów kurs → trwająca passa → ogólne. „Postęp w celu” wymaga, by coś już zrobiono (inaczej stany niżej byłyby nieosiągalne).
 * @param input stan użytkownika i bieżący czas
 * @returns stan, sytuacja (tekst + maskotka) i skrót dnia
 */
export function coachLog(input: CoachInput): CoachLog {
  const dayHash = hashDate(localDayKey(input.now));
  const log = (state: CoachState, situation: CoachSituation): CoachLog => ({ state, situation, dayHash });

  if (input.goalCompleted) return log('goal_complete', dayHash % 2 === 0 ? 'goal_complete' : 'goal_complete_alt');
  if (input.now.getHours() >= STREAK_RISK_HOUR && input.streakDays > 0) return log('streak_at_risk', 'streak_at_risk');
  if (input.dueCount > 0) return log('review_due', 'review_due');
  if (input.goalDone > 0 && input.goalRemaining > 0) return log('daily_goal', 'daily_goal');
  if (input.courseName) return log('resume', 'resume');
  if (input.streakDays > 0) return log('streak', 'streak');
  return log('general', 'greet');
}
