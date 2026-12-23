// Polityka efektów dźwiękowych: głośności i wybór dźwięków na ekranie wyniku (funkcje CZYSTE).
/** Events/volumes follow the reference bytecode; recordings are our own. No XP/SRS changes. */
export const UI_VOLUMES = { appOpen: 0.4, correct: 0.9, incorrect: 0.55, complete: 0.9, perfect: 1, levelup: 1 } as const;
export type UiSound = keyof typeof UI_VOLUMES;

type Completion = {
  kind: 'lesson' | 'challenge' | 'review' | 'exam';
  correct: number;
  total: number;
  answered: number;
  revealedCount: number;
  previousBestPercent: number | null;
  leveledUp: boolean;
};

/** Dźwięki na koniec sesji: `perfect` (bezbłędnie, bez odkryć), `complete` (powtórka, >= 60% lub nowy rekord lekcji), `levelup` (nowy poziom); bez odpowiedzi → []. */
export function completionSounds(input: Completion): UiSound[] {
  if (input.answered === 0 || input.total === 0) return [];
  const sounds: UiSound[] = [];
  const percent = Math.round((input.correct / input.total) * 100);
  const newBest = input.kind === 'lesson' && input.previousBestPercent != null && percent > input.previousBestPercent;
  if (input.kind === 'review') sounds.push('complete');
  else if (input.correct === input.total && input.revealedCount === 0) sounds.push('perfect');
  else if (percent >= 60 || newBest) sounds.push('complete');
  if (input.leveledUp) sounds.push('levelup');
  return sounds;
}
