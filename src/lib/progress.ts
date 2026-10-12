import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type Progress = {
  xp: number;
  streak: number;
  bestStreak: number;
  answered: Record<string, boolean>; // id pytania -> ostatnia odpowiedź poprawna?
};

const KEY = 'progress.v1';
const empty: Progress = { xp: 0, streak: 0, bestStreak: 0, answered: {} };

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
    if (raw) state = { ...empty, ...JSON.parse(raw) };
  } catch {}
  emit();
}

function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export function recordAnswer(questionId: string, correct: boolean) {
  const streak = correct ? state.streak + 1 : 0;
  state = {
    xp: state.xp + (correct ? 10 : 2),
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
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
