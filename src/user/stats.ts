// Funkcje CZYSTE: passa dni. Reguły: USER_DB_CONTRACT.md §7.3.
import { addDays, dayKey } from './srs';

/** Passa do wyświetlenia: 0, jeśli ostatnia nauka była wcześniej niż wczoraj. */
export function effectiveStreakDays(streakDays: number, lastActiveDate: string | null, now: Date): number {
  if (!lastActiveDate) return 0;
  const today = dayKey(now);
  return lastActiveDate === today || lastActiveDate === addDays(today, -1) ? streakDays : 0;
}

/** Nowa passa po pierwszej odpowiedzi danego dnia (kolejne odpowiedzi tego samego dnia jej nie zmieniają). */
export function nextStreakDays(streakDays: number, lastActiveDate: string | null, now: Date): { streakDays: number; increased: boolean } {
  const today = dayKey(now);
  if (lastActiveDate === today) return { streakDays, increased: false };
  return { streakDays: lastActiveDate === addDays(today, -1) ? streakDays + 1 : 1, increased: true };
}
