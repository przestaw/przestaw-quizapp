import { useSyncExternalStore } from 'react';

// Powiadomienie o zmianie danych użytkownika (USER_DB_CONTRACT.md §8).
let version = 0;
const listeners = new Set<() => void>();

/** Zwiększa wersję danych użytkownika i powiadamia subskrybentów. */
export function bump() {
  version++;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Bieżąca wersja danych użytkownika (licznik zapisów). */
export const getUserDataVersion = () => version;

/** Zmienia się po każdym zapisie w user.db — ekran dodaje to do zależności useAsync, żeby odświeżyć dane. */
export function useUserDataVersion(): number {
  return useSyncExternalStore(subscribe, getUserDataVersion);
}
