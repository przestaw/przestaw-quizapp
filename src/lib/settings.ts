import { useSyncExternalStore } from 'react';
import { ACCENTS, type AccentId, type AccentTokens } from '../theme/accents';
import { clearSettings, getAllSettings, initUserDb, saveSettings } from '../user/repo';

export { ACCENTS, accentTokens, type AccentId, type AccentTokens } from '../theme/accents';

// Ustawienia aplikacji. Trwały zapis: tabela `settings` w user.db (USER_DB_CONTRACT.md §9). Odczyt synchroniczny z pamięci.

export type Lang = 'pl' | 'en';

/** Dostępne języki interfejsu. */
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'pl', label: 'Polski' },
  { id: 'en', label: 'English' },
];

/** Dozwolone liczby pytań w lekcji. */
export const LESSON_SIZES = [15, 30, 45, 60] as const;
/** Dozwolone liczby pytań w wyzwaniu i powtórce. */
export const CHALLENGE_SIZES = [5, 10, 15, 20, 30] as const;
/** Cel dzienny: liczba RÓŻNYCH rodzajów ćwiczeń (lekcja, wyzwanie, powtórka) do wykonania danego dnia. */
export const DAILY_GOALS = [1, 2, 3] as const;

export type Settings = {
  lang: Lang;
  lessonSize: number;
  challengeSize: number;
  accent: AccentId;
  instantAnswer: boolean; // jednokrotny wybór: dotknięcie odpowiedzi od razu ją sprawdza (bez przycisku)
  soundEffects: boolean; // efekty aplikacji; odsłuch teorii jest osobną funkcją
  dailyGoal: number; // 1..3
  avatar: string; // id z content.db (`avatars`); '' = pierwszy dostępny
  saveExams: boolean; // zapis przebiegu egzaminu (kolejność pytań i opcji, wybory) w user.db; domyślnie wyłączony
};

const defaults: Settings = { lang: 'pl', lessonSize: 15, challengeSize: 10, accent: 'steel', instantAnswer: false, soundEffects: true, dailyGoal: 1, avatar: '', saveExams: false };

const pickNumber = (raw: unknown, allowed: readonly number[], fallback: number) => (allowed.includes(Number(raw)) ? Number(raw) : fallback);

/** Wartości z bazy są tekstem; nieznane lub błędne wracają do domyślnych. */
function sanitize(raw: Record<string, unknown>): Settings {
  return {
    lang: LANGS.some((l) => l.id === raw.lang) ? (raw.lang as Lang) : defaults.lang,
    lessonSize: pickNumber(raw.lessonSize, LESSON_SIZES, defaults.lessonSize),
    challengeSize: pickNumber(raw.challengeSize, CHALLENGE_SIZES, defaults.challengeSize),
    accent: ACCENTS.some((a) => a.id === raw.accent) ? (raw.accent as AccentId) : defaults.accent,
    instantAnswer: raw.instantAnswer === true || raw.instantAnswer === 'true',
    soundEffects: raw.soundEffects === false || raw.soundEffects === 'false' ? false : defaults.soundEffects,
    dailyGoal: pickNumber(raw.dailyGoal, DAILY_GOALS, defaults.dailyGoal),
    avatar: typeof raw.avatar === 'string' ? raw.avatar : defaults.avatar,
    saveExams: raw.saveExams === true || raw.saveExams === 'true',
  };
}

let state: Settings = defaults;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Rozwiązuje się po wczytaniu ustawień z user.db (ekrany startują dopiero po tym). */
export const settingsReady: Promise<void> = initUserDb()
  .then(getAllSettings)
  .then((raw) => {
    state = sanitize(raw);
    emit();
  });

/** Zmienia ustawienia (po walidacji), zapisuje zmienione klucze w user.db i powiadamia subskrybentów. */
export function updateSettings(patch: Partial<Settings>) {
  state = sanitize({ ...state, ...patch });
  const serialized = Object.fromEntries(Object.keys(patch).map((k) => [k, String(state[k as keyof Settings])]));
  saveSettings(serialized).catch((e) => console.warn('settings: zapis nie powiódł się', e));
  emit();
}

/** Przywraca ustawienia domyślne (postępy i zapisane kursy zostają). */
export function resetSettings() {
  state = defaults;
  clearSettings().catch((e) => console.warn('settings: czyszczenie nie powiodło się', e));
  emit();
}

/** Bieżące ustawienia (synchronicznie, poza Reactem). */
export function getSettings(): Settings {
  return state;
}

/** Hook: bieżące ustawienia, odświeżany po każdej zmianie. */
export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

/** Hook: kolory wybranego akcentu (nieznany id → pierwszy akcent). */
export function useAccent(): AccentTokens {
  const { accent } = useSettings();
  return ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0];
}
