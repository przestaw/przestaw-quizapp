// Hook do wczytywania danych asynchronicznych w ekranach (stan danych i błędu, ignorowanie spóźnionych wyników).
import { useEffect, useState } from 'react';

type Options = {
  /** Przy zmianie zależności zachowaj poprzednie dane do czasu nowych (bez migotania). Nie używać dla sesji quizu. */
  keepPrevious?: boolean;
};

/** Prosty loader danych asynchronicznych. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], options: Options = {}): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    setState((prev) => (options.keepPrevious ? { data: prev.data, error: null } : { data: null, error: null }));
    fn()
      .then((data) => alive && setState({ data, error: null }))
      .catch((e) => alive && setState({ data: null, error: String(e?.message ?? e) }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
