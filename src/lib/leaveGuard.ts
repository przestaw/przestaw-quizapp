// Strażnik wyjścia z ekranu (np. egzamin w toku): przyciski nagłówka pytają ekran, zanim go opuszczą.
type Guard = (leave: () => void) => void;

let guard: Guard | null = null;

/** Ustawia strażnika; zwraca funkcję zdejmującą (tylko jeśli nadal jest aktywny). */
export function setLeaveGuard(g: Guard): () => void {
  guard = g;
  return () => {
    if (guard === g) guard = null;
  };
}

/** Opuszcza ekran przez aktywnego strażnika (on decyduje, czy wywołać `leave`); bez strażnika — od razu. */
export function guardedLeave(leave: () => void): void {
  if (guard) guard(leave);
  else leave();
}
