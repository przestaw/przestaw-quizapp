import { useCallback } from 'react';
import { getSettings, Lang, useSettings } from '../lib/settings';
import { en } from './en';
import { Key, pl } from './pl';

const dictionaries: Record<Lang, Record<Key, string>> = { pl, en };

export type Params = Record<string, string | number>;

export function translate(lang: Lang, key: Key, params?: Params): string {
  let s = dictionaries[lang]?.[key] ?? pl[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Tłumaczenie poza komponentami (np. w Alert). */
export const tNow = (key: Key, params?: Params) => translate(getSettings().lang, key, params);

export function useT() {
  const { lang } = useSettings();
  return useCallback((key: Key, params?: Params) => translate(lang, key, params), [lang]);
}

export type { Key };
