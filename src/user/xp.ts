// Funkcje CZYSTE: XP, poziomy, rangi. Reguły: USER_DB_CONTRACT.md §7.2. Progi rang dostarcza baza treści (fasada).

/** XP za poprawną odpowiedź. */
export const XP_CORRECT = 15;
/** XP za błędną odpowiedź. */
export const XP_WRONG = 2;
/** XP potrzebne na jeden poziom. */
export const XP_PER_LEVEL = 500;

/** XP za odpowiedź. */
export function xpForAnswer(correct: boolean): number {
  return correct ? XP_CORRECT : XP_WRONG;
}

/** Poziom (od 1) i postęp w poziomie dla łącznego XP. */
export function levelFromXp(xp: number): { level: number; xpIntoLevel: number; xpPerLevel: number } {
  const safe = Math.max(0, Math.floor(xp));
  return { level: Math.floor(safe / XP_PER_LEVEL) + 1, xpIntoLevel: safe % XP_PER_LEVEL, xpPerLevel: XP_PER_LEVEL };
}

/**
 * Ranga dla poziomu: ostatni próg `minLevel <= level`.
 * @param ranks progi rang (dowolna kolejność)
 * @returns id rangi albo null (brak rang lub poziom poniżej pierwszego progu)
 */
export function rankForLevel(level: number, ranks: { id: string; minLevel: number }[]): string | null {
  let rank: string | null = null;
  let best = -Infinity;
  for (const r of ranks) if (level >= r.minLevel && r.minLevel > best) [rank, best] = [r.id, r.minLevel];
  return rank;
}
