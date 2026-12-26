import { scoreKey } from './csv';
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

export type ScoreDetail = { value: number | null; missing: string[]; scale: string; subscale?: string };

/** Podskale skali: z deklaracji `subscales`, a bez niej w kolejności pierwszego pytania. */
export function subscalesOf(survey: Survey, scale: string): string[] {
  return survey.scales?.[scale]?.subscales ?? [...new Set(scoredItems(survey)
    .filter((i) => i.score.scale === scale && i.score.subscale !== undefined).map((i) => i.score.subscale!))];
}

/** Wyniki w kolejności eksportu: skala, zaraz za nią jej podskale. */
export function scoreKeys(survey: Survey): { key: string; scale: string; subscale?: string }[] {
  return Object.keys(survey.scales ?? {}).flatMap((scale) => [
    { key: scale, scale },
    ...subscalesOf(survey, scale).map((subscale) => ({ key: scoreKey(scale, subscale), scale, subscale })),
  ]);
}

/** Wynik każdej skali i podskali oraz pytania, których odpowiedzi brakuje do wyniku. */
export function scoreDetails(survey: Survey, a: Answers): Record<string, ScoreDetail> {
  const out: Record<string, ScoreDetail> = {};
  const items = scoredItems(survey);
  const byId = new Map(survey.sections.flatMap((s) => s.items).map((i) => [i.id, i]));
  const keys = scoreKeys(survey);
  // Podskale przed skalą: wynik łączny `total: subscales` korzysta z ich wyników.
  for (const { key, scale, subscale } of [...keys.filter((k) => k.subscale !== undefined), ...keys.filter((k) => k.subscale === undefined)]) {
    const def = survey.scales![scale];
    const method = SCORE_METHODS[def.method];
    if (!method) throw new Error(`Unknown score method "${def.method}"`);
    if (subscale === undefined && def.total === 'subscales') {
      const parts = keys.filter((k) => k.scale === scale && k.subscale !== undefined).map((k) => out[k.key]);
      const missing = [...new Set(parts.flatMap((p) => p.missing))];
      // Podskala bez wyniku i bez braków (wszystkie pytania pominięte, `skip`) nie liczy się, tak jak pominięte pytanie.
      const values = parts.filter((p) => p.value !== null).map((p) => [p.value!]);
      out[key] = { value: missing.length ? null : method(values), missing, scale };
      continue;
    }
    const groups = new Map<string, number[]>();
    const missing = new Set<string>();
    for (const item of items) {
      if (item.score.scale !== scale || (subscale !== undefined && item.score.subscale !== subscale)) continue;
      const p = points(item, a, byId);
      if (p === 'missing') missing.add(isVisible(item, a) ? item.id : item.showIf!.id);
      if (typeof p !== 'number') continue;
      const group = item.score.pair ?? item.id;
      groups.set(group, [...(groups.get(group) ?? []), p]);
    }
    out[key] = { value: missing.size ? null : method([...groups.values()]), missing: [...missing], scale, ...(subscale === undefined ? {} : { subscale }) };
  }
  return Object.fromEntries(keys.map((k) => [k.key, out[k.key]]));
}
export function scores(survey: Survey, a: Answers): Record<string, number | null> {
  return Object.fromEntries(Object.entries(scoreDetails(survey, a)).map(([k, v]) => [k, v.value]));
}

/** Wynik do eksportu i ekranu: najwyżej 2 miejsca po przecinku. */
export const roundScore = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
export const formatScore = (v: number | null) => (v === null ? '' : String(roundScore(v)));
