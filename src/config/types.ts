/** Funkcje aplikacji klienta (moduł `@quiz/appConfig`). */
export type AppConfig = {
  /** Nauka: Start ze statystykami, kursy, wyzwania, teoria, profil i efekty dźwiękowe. Wyłączona: content.db nie jest otwierana. */
  learning: boolean;
  /** Definicje ankiet w formacie `przestaw-survey` (doc/ANKIETY.md), sprawdzane przy starcie. Pusta lista ukrywa ankiety. */
  surveys: readonly unknown[];
};

