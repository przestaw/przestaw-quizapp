import { cellKey, inputKey, isQuestion, isVisible, selectedIds } from './logic';
import { roundScore, scores } from './score';
import type { Answers, Section, Survey } from './types';

export const RESPONSE_FORMAT = 'przestaw-survey-response';
/** Wersja 2: `scores` zawiera też podskale (`skala_podskala`); null = brak wyniku, 0 = wynik zero. */
export const RESPONSE_FORMAT_VERSION = 2;

/** Odpowiedzi na widoczne pytania, jak w CSV: bez pustych pól i bez dopisków przy niezaznaczonych odpowiedziach. */
export function cleanAnswers(sections: Section[], a: Answers): Answers {
  const out: Answers = {};
  const put = (key: string) => {
    const v = a[key];
    const value = typeof v === 'string' ? v.trim() : v;
    if (value?.length) out[key] = value;
  };
  for (const item of sections.flatMap((s) => s.items)) {
    if (!isQuestion(item) || !isVisible(item, a)) continue;
    if (item.type === 'table') {
      for (let r = 1; r <= item.rows; r++) for (const c of item.columns) put(cellKey(item.id, r, c.id));
      continue;
    }
    put(item.id);
    if ('options' in item) for (const o of item.options) if (o.input && selectedIds(item, a).includes(o.id)) put(inputKey(item.id, o.id));
  }
  return out;
}

type Session = { id: string; createdAt: string; updatedAt: string; answers: Answers };

/** Jedna ankieta w wierszu. Wielokrotny wybór jest listą, tekst bez apostrofu, który CSV dodaje dla arkusza. */
export function answersJsonl(survey: Survey, sessions: Session[]): string {
  return sessions
    .map((s) =>
      JSON.stringify({
        format: RESPONSE_FORMAT,
        version: RESPONSE_FORMAT_VERSION,
        survey: survey.id,
        revision: survey.revision,
        id: s.id,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        answers: cleanAnswers(survey.sections, s.answers),
        ...(survey.scales ? { scores: Object.fromEntries(Object.entries(scores(survey, s.answers)).map(([k, v]) => [k, roundScore(v)])) } : {}),
      }) + '\n',
    )
    .join('');
}

