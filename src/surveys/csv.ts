import { cellKey, inputKey, isQuestion, isVisible, selectedIds } from './logic';
import type { Answers, Section } from './types';

type Column = { name: string; question: string; values: string; get: (a: Answers) => string };

/** Teksty opisu kolumn w języku interfejsu. Program OCR (survey.py) tworzy ten sam opis z tekstami polskimi. */
export type CodebookLabels = { column: string; question: string; values: string; text: string; number: string; checked: string };

/** Kolumny eksportu przed odpowiedziami. Pytanie, dopisek ani komórka tabeli nie mogą mieć takiej nazwy. */
export const EXPORT_META_COLUMNS = ['id', 'survey', 'status', 'zmieniono'] as const;
/** Klucz wyniku: nazwa skali albo „skala_podskala”. */
export const scoreKey = (scale: string, subscale?: string) => (subscale === undefined ? scale : `${scale}_${subscale}`);
export const scoreColumn = (key: string) => `wynik_${key}`;

const str = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : '');
// Wpisany tekst zaczynający się od = + - @ arkusz potraktowałby jak formułę.
const freeText = (v: string | string[] | undefined) => str(v).replace(/^[=+\-@]/, "'$&");

/** Kolumny w kolejności formularza. Wielokrotny wybór = osobna kolumna 0/1 na odpowiedź; puste = brak odpowiedzi albo pytanie nie dotyczy. */
export function buildColumns(sections: Section[], labels?: CodebookLabels): Column[] {
  // Eksport odpowiedzi nie zapisuje opisu wartości, więc nie potrzebuje etykiet.
  const L = labels ?? { column: '', question: '', values: '', text: '', number: '', checked: '' };
  const columns: Column[] = [];
  for (const section of sections) {
    for (const item of section.items) {
      if (!isQuestion(item)) continue;
      const add = (name: string, question: string, values: string, get: (a: Answers) => string) =>
        columns.push({ name, question: `${section.survey} / ${section.title} / ${question}`, values, get: (a) => (isVisible(item, a) ? get(a) : '') });

      if (item.type === 'table') {
        for (let r = 1; r <= item.rows; r++)
          for (const c of item.columns) add(cellKey(item.id, r, c.id), `${item.text} ${c.label} (${r})`, L.text, (a) => freeText(a[cellKey(item.id, r, c.id)]));
        continue;
      }
      if (!('options' in item)) {
        const get = item.type === 'number' ? (a: Answers) => str(a[item.id]) : (a: Answers) => freeText(a[item.id]);
        add(item.id, item.text, item.unit ?? (item.type === 'number' ? L.number : L.text), get);
        continue;
      }
      if (item.type === 'single') add(item.id, item.text, item.options.map((o) => `${o.id} = ${o.text}`).join(' | '), (a) => str(a[item.id]));
      for (const o of item.options) {
        if (item.type === 'multi')
          add(`${item.id}_${o.id}`, `${item.text} [${o.text}]`, L.checked, (a) => {
            const sel = selectedIds(item, a);
            return sel.length === 0 ? '' : sel.includes(o.id) ? '1' : '0';
          });
        if (o.input) {
          const key = inputKey(item.id, o.id);
          const { numeric, label } = o.input;
          add(key, `${item.text} [${o.text}] ${label}`, numeric ? L.number : L.text, (a) => (selectedIds(item, a).includes(o.id) ? (numeric ? str(a[key]) : freeText(a[key])) : ''));
        }
      }
    }
  }
  return columns;
}

/** Średnik, CRLF i BOM: polski Excel otwiera taki plik bez importu. */
export function toCsv(rows: string[][]): string {
  return '\uFEFF' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n') + '\r\n';
}

export function answersCsv(sections: Section[], sessions: { id: string; answers: Answers }[]): string {
  const columns = buildColumns(sections);
  return toCsv([['id', ...columns.map((c) => c.name)], ...sessions.map((s) => [s.id, ...columns.map((c) => c.get(s.answers))])]);
}

/** Opis kolumn: pytanie i znaczenie wartości. */
export function codebookCsv(sections: Section[], labels: CodebookLabels): string {
  return toCsv([[labels.column, labels.question, labels.values], ...buildColumns(sections, labels).map((c) => [c.name, c.question, c.values])]);
}
