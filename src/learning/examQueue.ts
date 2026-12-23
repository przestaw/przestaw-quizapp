// Kolejka egzaminu próbnego (Etap B1) — czysta logika (bez bazy, expo i Reacta).
// Odpowiedzi robocze żyją tylko w stanie kolejki; do user.db trafiają dopiero po `finalize`.
// Każda akcja zwraca NOWY obiekt stanu (poprzedni pozostaje bez zmian).

export type ExamQueueState = {
  /** Kolejność losowania (stała; wg niej `unanswered` i `finalize`). */
  readonly drawn: readonly string[];
  /** Kolejność przechodzenia: „Na koniec” przesuwa pytanie za ostatnie. */
  readonly order: readonly string[];
  readonly pos: number;
  /** Odłożone pytania, do których użytkownik jeszcze nie doszedł (w kolejności odkładania). */
  readonly postponed: readonly string[];
  readonly drafts: Readonly<Record<string, readonly string[]>>;
};

export type ExamAnswer = { questionId: string; optionIds: string[] };

const finalized = new WeakSet<ExamQueueState>();

/** Nowa kolejka: kolejność przechodzenia = kolejność losowania, start na pierwszym pytaniu. */
export function createExamQueue(questionIds: string[]): ExamQueueState {
  return { drawn: [...questionIds], order: [...questionIds], pos: 0, postponed: [], drafts: {} };
}

/** Id bieżącego pytania. */
export function current(state: ExamQueueState): string {
  return state.order[state.pos];
}

/** Pozycja bieżącego pytania w kolejce (od 0). */
export function position(state: ExamQueueState): number {
  return state.pos;
}

/** Numer bieżącego pytania w kolejności losowania (od 1). */
export function drawNumber(state: ExamQueueState, questionId: string = current(state)): number {
  return state.drawn.indexOf(questionId) + 1;
}

/** Liczba odłożonych pytań, do których użytkownik jeszcze nie doszedł. */
export function postponedCount(state: ExamQueueState): number {
  return state.postponed.length;
}

/** Czy bieżące pytanie jest ostatnie w kolejności przechodzenia. */
export function isLast(state: ExamQueueState): boolean {
  return state.pos >= state.order.length - 1;
}

/** Zapisuje roboczą odpowiedź na pytanie (zastępuje poprzednią); pytanie spoza egzaminu → błąd. */
export function select(state: ExamQueueState, questionId: string, optionIds: string[]): ExamQueueState {
  if (!state.drawn.includes(questionId)) throw new Error(`examQueue.select: pytanie spoza egzaminu (${questionId})`);
  return { ...state, drafts: { ...state.drafts, [questionId]: [...optionIds] } };
}

/** Kopia roboczej odpowiedzi na pytanie (domyślnie bieżące); brak odpowiedzi = []. */
export function selected(state: ExamQueueState, questionId: string = current(state)): string[] {
  return [...(state.drafts[questionId] ?? [])];
}

/** Dojście do odłożonego pytania zdejmuje je z licznika odłożonych. */
function moveTo(state: ExamQueueState, pos: number): ExamQueueState {
  if (pos === state.pos || pos < 0 || pos >= state.order.length) return state;
  const id = state.order[pos];
  return { ...state, pos, postponed: state.postponed.includes(id) ? state.postponed.filter((x) => x !== id) : state.postponed };
}

/** Przejście do następnego pytania (na ostatnim — bez zmian). */
export function next(state: ExamQueueState): ExamQueueState {
  return moveTo(state, state.pos + 1);
}

/** Powrót do poprzedniego pytania (na pierwszym — bez zmian). */
export function back(state: ExamQueueState): ExamQueueState {
  return moveTo(state, state.pos - 1);
}

/** „Na koniec”: bieżące pytanie trafia za ostatnie, bieżącym staje się następne (na ostatnim — bez zmian). */
export function postpone(state: ExamQueueState): ExamQueueState {
  if (isLast(state)) return state;
  const id = current(state);
  const order = [...state.order.slice(0, state.pos), ...state.order.slice(state.pos + 1), id];
  return moveTo({ ...state, order, postponed: [...state.postponed.filter((x) => x !== id), id], pos: state.pos - 1 }, state.pos);
}

/** Id pytań bez roboczej odpowiedzi, w kolejności losowania. */
export function unanswered(state: ExamQueueState): string[] {
  return state.drawn.filter((id) => !(state.drafts[id]?.length));
}

/** Jednorazowy wynik w kolejności losowania (brak odpowiedzi = []); ponowne wywołanie dla tego samego stanu → null. */
export function finalize(state: ExamQueueState): ExamAnswer[] | null {
  if (finalized.has(state)) return null;
  finalized.add(state);
  return state.drawn.map((questionId) => ({ questionId, optionIds: selected(state, questionId) }));
}
