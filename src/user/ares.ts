// Funkcje CZYSTE: losowanie ważone bez powtórzeń (A-Res, Efraimidis–Spirakis). Reguły: USER_DB_CONTRACT.md §7.4.

const DAY_MS = 86_400_000;

/** Waga pytania nigdy niewidzianego. */
export const WEIGHT_UNSEEN = 500;
/** Waga pytania z odpowiedzią dzisiaj. */
export const WEIGHT_TODAY = 1;
/** Limit dni w wadze (waga = min(dni, limit) × 10). */
export const WEIGHT_CAP_DAYS = 50;

/** Waga pytania wg czasu od ostatniej odpowiedzi (null = nigdy niewidziane). */
export function weightFor(lastAnsweredAt: number | null, nowMs: number): number {
  if (lastAnsweredAt == null) return WEIGHT_UNSEEN;
  const days = Math.floor((nowMs - lastAnsweredAt) / DAY_MS);
  if (days < 1) return WEIGHT_TODAY;
  return Math.min(WEIGHT_CAP_DAYS, days) * 10;
}

/**
 * Wybiera `n` elementów bez powtórzeń z prawdopodobieństwem proporcjonalnym do wagi.
 * Klucz k = U^(1/w); sortujemy malejąco po k. `rng` ma zwracać wartość w [0, 1).
 */
export function weightedSample<T extends { lastAnsweredAt: number | null }>(
  items: T[],
  n: number,
  nowMs: number,
  rng: () => number = Math.random,
): T[] {
  if (n <= 0) return [];
  return items
    .map((item) => {
      const u = Math.max(rng(), Number.MIN_VALUE); // U musi być > 0
      return { item, key: Math.pow(u, 1 / weightFor(item.lastAnsweredAt, nowMs)) };
    })
    .sort((a, b) => b.key - a.key)
    .slice(0, n)
    .map((x) => x.item);
}
