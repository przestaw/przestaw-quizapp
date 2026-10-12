import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type Progress = {
  xp: number;
  run: number; // poprawne odpowiedzi z rzędu (bieżąca seria bez błędu)
  bestRun: number; // rekord: najwięcej poprawnych odpowiedzi z rzędu
  streakDays: number; // dni nauki z rzędu (stan na lastActiveDate)
  lastActiveDate: string | null; // YYYY-MM-DD, czas lokalny
  answered: Record<string, boolean>; // id pytania -> ostatnia odpowiedź poprawna?
};

const KEY = 'progress.v1';
const empty: Progress = { xp: 0, run: 0, bestRun: 0, streakDays: 0, lastActiveDate: null, answered: {} };

/** Data lokalna w formacie YYYY-MM-DD (dzień zmienia się o północy czasu urządzenia). */
export function dayKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

/** Passa w dniach do wyświetlenia: 0, jeśli ostatnia nauka była wcześniej niż wczoraj (passa przerwana). */
export function currentStreakDays(p: Progress, now: Date = new Date()): number {
  if (!p.lastActiveDate) return 0;
  return p.lastActiveDate === dayKey(now) || p.lastActiveDate === dayKey(addDays(now, -1)) ? p.streakDays : 0;
}

/** Zgodność ze starym zapisem (streak = poprawne z rzędu, bestStreak = rekord). */
function migrate(raw: Record<string, unknown>): Progress {
  const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  return {
    xp: num(raw.xp),
    run: num(raw.run, num(raw.streak)),
    bestRun: num(raw.bestRun, num(raw.bestStreak)),
    streakDays: num(raw.streakDays),
    lastActiveDate: typeof raw.lastActiveDate === 'string' ? raw.lastActiveDate : null,
    answered: raw.answered && typeof raw.answered === 'object' ? (raw.answered as Record<string, boolean>) : {},
  };
}

let state: Progress = empty;
let loaded = false;
const listeners = new Set<(p: Progress) => void>();

function emit() {
  listeners.forEach((l) => l(state));
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = migrate(JSON.parse(raw));
  } catch {}
  emit();
}

function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export function recordAnswer(questionId: string, correct: boolean) {
  const now = new Date();
  const today = dayKey(now);
  const run = correct ? state.run + 1 : 0;

  // Passa dzienna: pierwsza odpowiedź danego dnia przedłuża serię (jeśli wczoraj też była nauka) albo zaczyna nową.
  let streakDays = state.streakDays;
  if (state.lastActiveDate !== today) {
    streakDays = state.lastActiveDate === dayKey(addDays(now, -1)) ? state.streakDays + 1 : 1;
  }

  state = {
    xp: state.xp + (correct ? 10 : 2),
    run,
    bestRun: Math.max(state.bestRun, run),
    streakDays,
    lastActiveDate: today,
    answered: { ...state.answered, [questionId]: correct },
  };
  persist();
  emit();
}

export function resetProgress() {
  state = empty;
  persist();
  emit();
}

export function useProgress(): Progress {
  const [p, setP] = useState(state);
  useEffect(() => {
    listeners.add(setP);
    load().then(() => setP(state));
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}

/** Wczytuje zapisane postępy (jeśli jeszcze nie wczytano) — dla kodu spoza komponentów. */
export function loadProgress(): Promise<void> {
  return load();
}

export function getProgress(): Progress {
  return state;
}
