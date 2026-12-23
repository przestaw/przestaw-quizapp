// Ekran quizu porzuca sesję przy utracie fokusu (wyjście = koniec). Wyjątek: przejście do teorii z pytania —
// wtedy po powrocie quiz ma zostać w tym samym stanie. Flaga jest jednorazowa.
let keep = false;

/** Ustawia flagę: najbliższa utrata fokusu nie porzuca sesji quizu. */
export function keepQuizOnBlur(): void {
  keep = true;
}

/** Odczytuje i zeruje flagę zachowania quizu. */
export function consumeKeepQuizOnBlur(): boolean {
  const k = keep;
  keep = false;
  return k;
}
