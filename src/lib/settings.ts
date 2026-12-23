import { useSyncExternalStore } from 'react';
import { darkenForWhiteText, mix, withAlpha } from '../theme/color';
import { clearSettings, getAllSettings, initUserDb, saveSettings } from '../user/repo';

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

/** Predefiniowane kolory belek sekcji (tło + linia akcentu). */
export const ACCENTS = [
  { id: 'steel', bar: '#1C3A4B', line: '#4F8FB0' },
  { id: 'violet', bar: '#2B2158', line: '#7950F2' },
  { id: 'green', bar: '#14342A', line: '#3FB68B' },
  { id: 'teal', bar: '#103A3F', line: '#2CB5C0' },
  { id: 'amber', bar: '#3D2E0E', line: '#F59F00' },
  { id: 'red', bar: '#43191C', line: '#E5484D' },
  { id: 'graphite', bar: '#26262F', line: '#8A8A9A' },
] as const;
export type AccentId = (typeof ACCENTS)[number]['id'];

export type Settings = {
  lang: Lang;
  lessonSize: number;
  challengeSize: number;
  accent: AccentId;
  instantAnswer: boolean; // jednokrotny wybór: dotknięcie odpowiedzi od razu ją sprawdza (bez przycisku)
  soundEffects: boolean; // efekty aplikacji; odsłuch teorii jest osobną funkcją
  dailyGoal: number; // 1..3
  avatar: string; // id z content.db (`avatars`); '' = pierwszy dostępny
};

const defaults: Settings = { lang: 'pl', lessonSize: 15, challengeSize: 10, accent: 'steel', instantAnswer: false, soundEffects: true, dailyGoal: 1, avatar: '' };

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

/** Wszystkie kolory akcentu pochodzą z `line`; jedyne źródło dla przycisków, belek i zaznaczeń. */
export function accentTokens(a: (typeof ACCENTS)[number]) {
  return {
    ...a,
    fill: darkenForWhiteText(a.line), // tło przycisku głównego (biały tekst o kontraście >= 4.5)
    tint: withAlpha(a.line, 0.16), // tło przycisku tonalnego
    section: withAlpha(a.line, 0.22), // tło belki sekcji (na powierzchni ekranu)
    light: mix(a.line, '#FFFFFF', 0.35), // tekst na tle tonalnym
  };
}
export type AccentTokens = ReturnType<typeof accentTokens>;

/** Hook: kolory wybranego akcentu (nieznany id → pierwszy akcent). */
export function useAccent(): AccentTokens {
  const { accent } = useSettings();
  return accentTokens(ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0]);
}
