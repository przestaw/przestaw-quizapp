import type { Answers, ChoiceItem, Item, Participant, QuestionItem, Section, Survey } from './types';

/** Klucz dopisku przy odpowiedzi, np. „Inne: …”. */
export const inputKey = (itemId: string, optionId: string) => `${itemId}__${optionId}`;
/** Klucz komórki tabeli (wiersze od 1). */
export const cellKey = (itemId: string, row: number, columnId: string) => `${itemId}_${row}_${columnId}`;

export const isQuestion = (item: Item): item is QuestionItem => item.type !== 'heading' && item.type !== 'note';

export function isVisible(item: Item, a: Answers): boolean {
  return !item.showIf || a[item.showIf.id] === item.showIf.is;
}

export function selectedIds(item: ChoiceItem, a: Answers): string[] {
  const v = a[item.id];
  return Array.isArray(v) ? v : v ? [v] : [];
}

/** Nowa wartość po dotknięciu odpowiedzi; ponowne dotknięcie odznacza. */
export function toggleOption(item: ChoiceItem, a: Answers, optionId: string): string | string[] {
  const current = selectedIds(item, a);
  const has = current.includes(optionId);
  if (item.type === 'single') return has ? '' : optionId;
  if (has) return current.filter((x) => x !== optionId);
  const isExclusive = (id: string) => item.options.some((o) => o.id === id && o.exclusive);
  if (isExclusive(optionId)) return [optionId];
  return [...current.filter((x) => !isExclusive(x)), optionId];
}

/** Data w formacie RRRR-MM-DD z lat 1900–2100, która istnieje w kalendarzu. */
export function isValidDate(s: string): boolean {
  if (!/^(19\d\d|20\d\d|2100)-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function validateResponse(survey: Survey, a: Answers) {
  if (!String(a[survey.participant.codeField] ?? '').trim()) throw Error('Uzupełnij kod uczestnika.');
  for (const item of survey.sections.flatMap(s => s.items)) {
    if (!isVisible(item, a)) continue;
    const v = String(a[item.id] ?? '');
    if (v && item.type === 'date' && !isValidDate(v)) throw Error(`Popraw datę: ${item.text}`);
    if (v && item.type === 'number' && !/^\d+([.,]\d+)?$/.test(v)) throw Error(`Popraw liczbę: ${item.text}`);
  }
}

export function isAnswered(item: QuestionItem, a: Answers): boolean {
  if (item.type === 'table') return true;
  const v = a[item.id];
  if (Array.isArray(v)) return v.length > 0;
  if (!v?.trim()) return false;
  return item.type !== 'date' || isValidDate(v);
}

/** Postęp liczony po widocznych, nieopcjonalnych pytaniach. */
export function countAnswers(sections: Section[], a: Answers): { done: number; total: number } {
  const required = sections.flatMap((s) => s.items).filter((i): i is QuestionItem => isQuestion(i) && !i.optional && isVisible(i, a));
  return { done: required.filter((i) => isAnswered(i, a)).length, total: required.length };
}

/** Inne części z pytaniami bez odpowiedzi, od których zależy widoczność pytań w części `index`. */
export function blockingSections(sections: Section[], index: number, a: Answers): number[] {
  const owner = new Map<string, number>();
  sections.forEach((s, i) => s.items.forEach((item) => owner.set(item.id, i)));
  const out = new Set<number>();
  for (const item of sections[index].items) {
    const i = item.showIf ? owner.get(item.showIf.id) : undefined;
    if (item.showIf && i !== undefined && i !== index && !a[item.showIf.id]) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

/** Podpowiedź kolejnego kodu uczestnika: prefiks + największy użyty numer + 1. */
export function nextCode(p: Participant, usedCodes: string[]): string {
  const re = new RegExp(`^${p.codePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
  const max = Math.max(0, ...usedCodes.map((c) => Number(re.exec(c)?.[1] ?? 0)));
  return `${p.codePrefix}${String(max + 1).padStart(p.codeDigits, '0')}`;
}
