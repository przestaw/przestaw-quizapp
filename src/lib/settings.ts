import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type Lang = 'pl' | 'en';

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'pl', label: 'Polski' },
  { id: 'en', label: 'English' },
];

export const LESSON_SIZES = [15, 30, 45, 60] as const;
export const CHALLENGE_SIZES = [5, 10, 15, 20, 30] as const;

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
  enrolled: string[]; // id kursów, z których losowane jest wyzwanie
};

const KEY = 'settings.v1';
const defaults: Settings = { lang: 'pl', lessonSize: 15, challengeSize: 10, accent: 'steel', instantAnswer: false, enrolled: [] };

function sanitize(raw: Partial<Settings>): Settings {
  return {
    lang: LANGS.some((l) => l.id === raw.lang) ? (raw.lang as Lang) : defaults.lang,
    lessonSize: (LESSON_SIZES as readonly number[]).includes(raw.lessonSize as number) ? (raw.lessonSize as number) : defaults.lessonSize,
    challengeSize: (CHALLENGE_SIZES as readonly number[]).includes(raw.challengeSize as number) ? (raw.challengeSize as number) : defaults.challengeSize,
    accent: ACCENTS.some((a) => a.id === raw.accent) ? (raw.accent as AccentId) : defaults.accent,
    instantAnswer: raw.instantAnswer === true,
    enrolled: Array.isArray(raw.enrolled) ? raw.enrolled.filter((x) => typeof x === 'string') : [],
  };
}

let state: Settings = defaults;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Rozwiązuje się po wczytaniu zapisanych ustawień (używane przed pierwszym renderem ekranów). */
export const settingsReady: Promise<void> = AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) state = sanitize(JSON.parse(raw));
    emit();
  })
  .catch(() => {});

export function updateSettings(patch: Partial<Settings>) {
  state = sanitize({ ...state, ...patch });
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  emit();
}

export function toggleEnrolled(courseId: string) {
  const has = state.enrolled.includes(courseId);
  updateSettings({ enrolled: has ? state.enrolled.filter((c) => c !== courseId) : [...state.enrolled, courseId] });
}

export function getSettings(): Settings {
  return state;
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

export function useAccent() {
  const { accent } = useSettings();
  return ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0];
}
