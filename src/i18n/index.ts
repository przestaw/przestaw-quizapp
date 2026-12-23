// Teksty interfejsu: neutralne teksty domyślne (pl.ts, en.ts) + nadpisania z bazy treści (ui_texts).
// Teksty zależne od tematu treści (powitanie, rangi, sentencje) dostarcza baza — kod zna tylko klucze.
import { useCallback } from 'react';
import { getSettings, Lang, useSettings } from '../lib/settings';
import { en } from './en';
import { Key, pl } from './pl';

const dictionaries: Record<Lang, Record<Key, string>> = { pl, en };

/** Klucze definiowane wyłącznie przez dane (nazwy rang, pule wpisów karty dnia `coach.<sytuacja>.<n>[.sub]`). */
export type DataKey = `rank.${string}` | `coach.${string}`;
export type TextKey = Key | DataKey;

export type Params = Record<string, string | number>;

let overrides: Record<string, Record<string, string>> = {};

/** Ustawia nadpisania z bazy treści: język -> klucz -> tekst (wywołuje ContentGate po otwarciu bazy). */
export function setTextOverrides(texts: Record<string, Record<string, string>>) {
  overrides = texts;
}

/**
 * Polska odmiana liczebników w szablonach: `{n|pytanie|pytania|pytań}` (lub angielskie `{n|day|days}`).
 * Dla 3 form (PL): 1 -> one, 2..4 (poza 12..14) -> few, pozostałe -> many.
 * Dla 2 form (EN): 1 -> one, pozostałe -> other.
 */
function resolvePlurals(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\|([^}]+)\}/g, (match, key, formsRaw) => {
    const val = params[key];
    if (val === undefined) return match;
    const n = Math.abs(Number(val));
    const forms = String(formsRaw).split('|');
    if (forms.length === 2) {
      return n === 1 ? forms[0] : forms[1];
    }
    if (forms.length >= 3) {
      if (n === 1) return forms[0];
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
      return forms[2];
    }
    return forms[0];
  });
}

/** Surowy szablon: nadpisanie z bazy (język, potem pl) → tekst domyślny (język, potem pl) → sam klucz. */
function template(lang: Lang, key: TextKey): string {
  return overrides[lang]?.[key] ?? (dictionaries[lang] as Record<string, string>)[key] ?? overrides.pl?.[key] ?? (pl as Record<string, string>)[key] ?? key;
}

/** Tekst dla języka z podstawionymi parametrami `{x}` i odmianą liczebników. */
export function translate(lang: Lang, key: TextKey, params?: Params): string {
  let s = resolvePlurals(template(lang, key), params);
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Czy klucz ma tekst (z bazy albo domyślny), np. opcjonalny podtytuł wpisu. */
export function hasText(lang: Lang, key: TextKey): boolean {
  return template(lang, key) !== key;
}

/**
 * Pula ponumerowanych kluczy `prefix0..prefixN` (z bazy i domyślnych), rosnąco po numerze — np. wpisy karty dnia.
 * @returns klucze (nie teksty), żeby wywołujący mógł podstawić parametry i sięgnąć po klucze pochodne (`.sub`)
 */
export function textKeys(lang: Lang, prefix: string): TextKey[] {
  const keys = new Set([...Object.keys(overrides[lang] ?? {}), ...Object.keys(dictionaries[lang])]);
  const re = new RegExp(`^${prefix.replace(/\./g, '\\.')}(\\d+)$`);
  return [...keys]
    .map((k) => [k, re.exec(k)?.[1]] as const)
    .filter((e): e is readonly [string, string] => e[1] !== undefined)
    .sort((x, y) => Number(x[1]) - Number(y[1]))
    .map(([k]) => k as TextKey);
}

/** Tłumaczenie poza komponentami (np. w Alert). */
export const tNow = (key: TextKey, params?: Params) => translate(getSettings().lang, key, params);

/** Funkcja tłumacząca dla bieżącego języka interfejsu (reaktywna na zmianę języka). */
export function useT() {
  const { lang } = useSettings();
  return useCallback((key: TextKey, params?: Params) => translate(lang, key, params), [lang]);
}

export type { Key };
