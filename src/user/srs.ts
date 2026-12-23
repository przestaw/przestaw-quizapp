// Funkcje CZYSTE harmonogramu powtórek (SRS). Bez expo/react; czas przekazywany z zewnątrz. Reguły: USER_DB_CONTRACT.md §7.1.

/** Kolejne interwały powtórek (dni) dla serii poprawnych odpowiedzi 1, 2, 3…; ostatni obowiązuje dalej. */
export const SRS_INTERVALS = [1, 3, 8, 20, 50] as const; // dni
/** Seria poprawnych odpowiedzi, od której pytanie jest opanowane. */
export const MASTERED_STREAK = 3;

export type QuestionState = {
  streakCorrect: number;
  lastCorrect: boolean | null;
  seenCount: number;
  wrongCount: number;
  lastAnsweredAt: number | null; // epoch ms
  intervalDays: number;
  dueAt: string | null; // YYYY-MM-DD (dzień lokalny)
};

/** Stan pytania jeszcze niewidzianego. */
export const EMPTY_STATE: QuestionState = {
  streakCorrect: 0,
  lastCorrect: null,
  seenCount: 0,
  wrongCount: 0,
  lastAnsweredAt: null,
  intervalDays: 0,
  dueAt: null,
};

/** Dzień lokalny urządzenia jako YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Klucz dnia przesunięty o n dni (n może być ujemne). */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

/** Liczba pełnych dni od `from` do `to` (klucze dni). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Czy pytanie jest opanowane (seria poprawnych >= MASTERED_STREAK). */
export function isMastered(s: Pick<QuestionState, 'streakCorrect'>): boolean {
  return s.streakCorrect >= MASTERED_STREAK;
}

/** Czy termin powtórki przypada dziś lub wcześniej (brak terminu = nie). */
export function isDue(s: Pick<QuestionState, 'dueAt'>, today: string): boolean {
  return s.dueAt != null && s.dueAt <= today;
}

/**
 * Nowy stan pytania po odpowiedzi. Harmonogram (streak/interwał/termin) wyznacza PIERWSZA odpowiedź danego dnia;
 * kolejne tego samego dnia (np. to samo pytanie w drugim module) aktualizują tylko liczniki.
 */
export function applyAnswer(prev: QuestionState, correct: boolean, now: Date): QuestionState {
  const today = dayKey(now);
  const answeredToday = prev.lastAnsweredAt != null && dayKey(new Date(prev.lastAnsweredAt)) === today;

  const base: QuestionState = {
    ...prev,
    lastCorrect: correct,
    seenCount: prev.seenCount + 1,
    wrongCount: prev.wrongCount + (correct ? 0 : 1),
    lastAnsweredAt: now.getTime(),
  };
  if (answeredToday) return base;

  if (correct) {
    const streakCorrect = prev.streakCorrect + 1;
    const intervalDays = SRS_INTERVALS[Math.min(streakCorrect - 1, SRS_INTERVALS.length - 1)];
    return { ...base, streakCorrect, intervalDays, dueAt: addDays(today, intervalDays) };
  }
  return { ...base, streakCorrect: 0, intervalDays: 1, dueAt: addDays(today, 1) };
}
