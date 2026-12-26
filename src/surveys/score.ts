import { isVisible, selectedIds } from './logic';
import type { Answers, ChoiceItem, Item, ItemScore, Survey } from './types';

/**
 * Metody skal. Argument: grupy punktów, jedna grupa na parę (`pair`) albo na pojedyncze pytanie.
 * Nowa metoda to nowa funkcja w tym słowniku; jej nazwę podaje definicja ankiety w `scales.*.method`.
 */
export const SCORE_METHODS: Record<string, (groups: number[][]) => number | null> = {
  sum: (g) => g.flat().reduce((a, b) => a + b, 0),
  mean: (g) => {
    const v = g.flat();
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  },
  // Średnia harmoniczna dąży do 0, gdy któraś wartość jest równa 0.
  'harmonic-mean': (g) => {
    const v = g.flat();
    if (!v.length || v.some((x) => x < 0)) return null;
    return v.some((x) => x === 0) ? 0 : v.length / v.reduce((a, b) => a + 1 / b, 0);
  },
  'sum-of-products': (g) => g.reduce((a, x) => a + x.reduce((p, y) => p * y, 1), 0),
};

type Scored = ChoiceItem & { score: ItemScore };

export function scoredItems(survey: Survey): Scored[] {
  return survey.sections.flatMap((s) => s.items).filter((i): i is Scored => i.type === 'single' && !!i.score);
}

/** Punkty pytania: liczba, `skip` (nie liczy się) albo `missing` (brak odpowiedzi potrzebnej do wyniku). */
function points(item: Scored, a: Answers, byId: Map<string, Item>): number | 'skip' | 'missing' {
  if (!isVisible(item, a)) {
    const target = byId.get(item.showIf!.id)!;
    // Brak odpowiedzi na pytanie warunkowe; gdy ono samo jest ukryte, liczy się jak ukryte pytanie.
    if (!a[target.id] && isVisible(target, a)) return 'missing';
    return item.score.whenHidden === 'skip' ? 'skip' : 0;
  }
  const index = item.options.findIndex((o) => o.id === selectedIds(item, a)[0]);
  return index < 0 ? 'missing' : item.score.points[index];
}

/** Wynik każdej skali i pytania, których odpowiedzi brakuje do wyniku. */
export function scoreDetails(survey: Survey, a: Answers): Record<string, { value: number | null; missing: string[] }> {
  const out: Record<string, { value: number | null; missing: string[] }> = {};
  const items = scoredItems(survey);
  const byId = new Map(survey.sections.flatMap((s) => s.items).map((i) => [i.id, i]));
  for (const [name, scale] of Object.entries(survey.scales ?? {})) {
    const method = SCORE_METHODS[scale.method];
    if (!method) throw new Error(`Unknown score method "${scale.method}"`);
    const groups = new Map<string, number[]>();
    const missing = new Set<string>();
    for (const item of items) {
      if (item.score.scale !== name) continue;
      const p = points(item, a, byId);
      if (p === 'missing') missing.add(isVisible(item, a) ? item.id : item.showIf!.id);
      if (typeof p !== 'number') continue;
      const key = item.score.pair ?? item.id;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    out[name] = { value: missing.size ? null : method([...groups.values()]), missing: [...missing] };
  }
  return out;
}

/** Wynik każdej skali; `null`, gdy brakuje odpowiedzi potrzebnej do wyniku. */
export function scores(survey: Survey, a: Answers): Record<string, number | null> {
  return Object.fromEntries(Object.entries(scoreDetails(survey, a)).map(([k, v]) => [k, v.value]));
}

/** Wynik do eksportu i ekranu: najwyżej 2 miejsca po przecinku. */
export const roundScore = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
export const formatScore = (v: number | null) => (v === null ? '' : String(roundScore(v)));
