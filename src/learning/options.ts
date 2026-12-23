// Opcje odpowiedzi w sesji: jednorazowe tasowanie i odkrywanie poprawnych odpowiedzi (tylko lekcje i powtórki).
/** Shuffle once when opening a session, preserving option IDs and source objects. */
export function shuffleOptions<T>(options: readonly T[], random: () => number = Math.random): T[] {
  const result = [...options];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

/** Czy dany rodzaj sesji pozwala odkryć odpowiedź (lekcja, powtórka). */
export function canRevealAnswer(kind: string): boolean {
  return kind === 'lesson' || kind === 'review';
}

/** Id poprawnych opcji do odkrycia; rodzaj sesji bez odkrywania → błąd. */
export function revealedOptionIds(kind: string, options: readonly { id: string; correct: boolean }[]): string[] {
  if (!canRevealAnswer(kind)) throw new Error('Answer reveal is only available in lessons and reviews');
  return options.filter((o) => o.correct).map((o) => o.id);
}
