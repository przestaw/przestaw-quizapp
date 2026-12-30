// Pomocnicze funkcje CZYSTE dla widoków Teorii: spłaszczanie drzewa działów do listy kart i opis kart.
import type { ChapterOptions, TheoryChapter, TheoryFigure } from '../db/types';
export { replacesMainImage, selectBlocks } from '../db/widgets';

/** Karta na liście działu: plansza, etykieta podrozdziału i opcje układu działu. */
export type TheoryCard = { figure: TheoryFigure; section: string; options: ChapterOptions };

/** Wszystkie karty działu jako jedna lista (podrozdział jako etykieta; opcje układu dziedziczone z działu). */
export function flattenCards(group: TheoryChapter, options: ChapterOptions = group.options): TheoryCard[] {
  const out: TheoryCard[] = group.figures.map((figure) => ({ figure, section: group.title, options }));
  for (const child of group.children) out.push(...flattenCards(child, options));
  return out;
}

/** Dział (najwyższego poziomu) zawierający kartę. */
export function findGroupOfFigure(groups: TheoryChapter[], figureId: string): TheoryChapter | undefined {
  return groups.find((g) => flattenCards(g).some((c) => c.figure.id === figureId));
}

/** Linia pod tytułem karty na liście: znacznik i podtytuł karty albo „dział · przepis”. */
export function cardListMeta({ figure: f, section }: TheoryCard): string {
  if (f.tag || f.subtitle) return [f.tag?.label, f.subtitle].filter(Boolean).join(' · ');
  return f.ruleRef ? `${section} · ${f.ruleRef}` : section;
}
