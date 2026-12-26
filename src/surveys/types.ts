// Ankieta w formacie `przestaw-survey` po walidacji (validate.ts). Opis formatu: doc/ANKIETY.md.

export type SurveyOption = {
  id: string; // wartość zapisywana w bazie i w eksporcie
  text: string;
  exclusive?: boolean; // wielokrotny wybór: wyklucza pozostałe odpowiedzi
  input?: { label: string; numeric?: boolean; multiline?: boolean }; // dopisek przy odpowiedzi
};

export type ShowIf = { id: string; is: string };

type Base = {
  id: string; // stabilny: klucz odpowiedzi i nazwa kolumny w CSV
  text: string;
  optional?: boolean; // puste pole jest poprawną odpowiedzią, więc nie liczy się do braków
  showIf?: ShowIf;
};

/** Punkty odpowiedzi jednokrotnego wyboru w skali; `points` w kolejności `options`. */
export type ItemScore = {
  scale: string;
  points: number[];
  subscale?: string; // pytanie liczy się do skali i do tej podskali, tą samą metodą
  pair?: string; // pytania z tą samą parą tworzą jedną grupę (np. iloczyn w sum-of-products)
  whenHidden?: 'zero' | 'skip'; // pytanie ukryte przez warunek: 0 punktów (domyślnie) albo pominięte
};

export type ChoiceItem = Base & { type: 'single' | 'multi'; options: SurveyOption[]; inline?: boolean; score?: ItemScore };
export type FieldItem = Base & { type: 'number' | 'text' | 'date'; unit?: string; multiline?: boolean };
export type TableItem = Base & { type: 'table'; rows: number; columns: { id: string; label: string }[] };
export type NoteItem = { type: 'heading' | 'note'; id: string; text: string; showIf?: ShowIf };

export type QuestionItem = ChoiceItem | FieldItem | TableItem;
export type Item = QuestionItem | NoteItem;

/** Część formularza; `survey` grupuje części jednego kwestionariusza w spisie. */
export type Section = { id: string; survey: string; title: string; items: Item[] };

/** Kod uczestnika i pola przepisywane z poprzedniej ankiety. */
export type Participant = {
  codeField: string; // pytanie typu text z kodem uczestnika
  codePrefix: string; // podpowiedź kolejnego kodu: prefiks + numer
  codeDigits: number;
  dateField?: string; // pytanie typu date wypełniane dzisiejszą datą
  carryOver: string[]; // pytania przepisywane z ostatniej ankiety (np. miejsce, badacz)
};

/**
 * Skala wyniku; `method` to nazwa funkcji z SCORE_METHODS (score.ts). Od wersji 2 formatu:
 * `subscales` – podskale tej skali w kolejności eksportu (każda musi mieć pytania, pytania nie mogą wskazać innej);
 * `total` – wynik skali z jej pytań (`items`, domyślnie) albo tą samą metodą z wyników podskal (`subscales`).
 */
export type Scale = { method: string; subscales?: string[]; total?: 'items' | 'subscales' };

export type Survey = { id: string; revision: string; title: string; participant: Participant; sections: Section[]; scales?: Record<string, Scale>;
  /** Starsza wersja formatu: tylko do zapisanych egzemplarzy, bez nowych ankiet i skanów. `title` = tytuł z pliku, bez dopisku wersji. */
  archived?: { title: string } };

/** Klucz → id odpowiedzi, lista id (wielokrotny wybór) albo wpisany tekst. */
export type Answers = Record<string, string | string[]>;

