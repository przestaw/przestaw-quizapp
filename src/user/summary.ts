// Funkcje CZYSTE: znaczniki modułów i bilans powtórek. Reguły: GAMIFICATION_DESIGN.md §6, USER_DB_CONTRACT.md §7.

export type ModuleBadge = 'exam_ready' | 'almost' | 'in_progress';

/** Próg (%) najlepszego wyniku dla znacznika „gotowy do egzaminu”. */
export const EXAM_READY_PERCENT = 90;
/** Próg (%) najlepszego wyniku dla znacznika „prawie”. */
export const ALMOST_PERCENT = 60;
/** Do „najlepszego wyniku” liczą się tylko pełne lekcje o co najmniej tylu pytaniach. */
export const BEST_MIN_QUESTIONS = 10;

/** `null` = brak zaliczonej lekcji; wtedy znacznik „W trakcie” nie jest pokazywany (decyduje ekran). */
export function moduleBadge(bestPercent: number | null): ModuleBadge {
  if (bestPercent != null && bestPercent >= EXAM_READY_PERCENT) return 'exam_ready';
  if (bestPercent != null && bestPercent >= ALMOST_PERCENT) return 'almost';
  return 'in_progress';
}

export type SrsBalanceItem = { days: number; count: number };

/** Grupuje „za ile dni wróci pytanie” (1 = jutro) rosnąco; dni < 1 traktujemy jak jutro. */
export function srsBalance(nextReviewInDays: number[]): SrsBalanceItem[] {
  const counts = new Map<number, number>();
  for (const d of nextReviewInDays) {
    const key = Math.max(1, Math.round(d));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([days, count]) => ({ days, count })).sort((a, b) => a.days - b.days);
}
