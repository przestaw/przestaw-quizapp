# Przestaw QuizApp — aplikacja Android (React Native / Expo)

Projekt otwierasz w Android Studio z **korzenia** `przestaw-quizapp`. Moduł Gradle `:app` (katalog `app/`)
to natywna powłoka RN, więc przycisk Run uruchamia aplikację bezpośrednio (np. na „Medium Phone API 37").
Do działania wymagane są `node` i `npm`; JDK 17+ jako Gradle JDK.

```bash
npm install --legacy-peer-deps   # jednorazowo (node_modules)
```
Bundle JS jest wbudowywany także w debugu (`debuggableVariants = []` w `app/build.gradle`),
więc Run działa bez Metro. Do szybkiej pracy z hot reload usuń tę linię i uruchom `npm start`.

## Struktura
- `app/`, `build.gradle`, `settings.gradle`, `gradle/` — natywny projekt Android (moduł `:app`).
- `src/app/` — ekrany (expo-router, **prawy drawer**): Start, Kursy, Wyzwania, Teoria, Ustawienia, `quiz/[id]`.
- `src/` — motyw (czarny, kanciasty), warstwa bazy `src/db` (expo-sqlite), komponenty, postępy (AsyncStorage).
- `db/schema_content.sql` + `scripts/seed_content_db.py` (`npm run db:seed`) — generuje `assets/db/content.db` (kursy → moduły → pytania, teoria, grafiki w BLOB).
- `content/test/` — dane testowe (`seed.json`, `theory.json`, grafiki generowane skryptem `scripts/make_test_assets.py`); opis w `doc/MIGRACJA.md`.
- `content/corrections/` — poprawki treści nakładane przy seedzie; zob. `DB_CONTENT_PLAN.md`.
- `GAMIFICATION_DESIGN.md` — propozycja poziomów, powtórek i wyzwań.

Repozytorium nie zawiera treści (pytań, teorii, grafik tematycznych): kod pochodzi z przepisanej historii aplikacji,
a dane to wyłącznie zestaw testowy. Mapowanie i audyt: `doc/MIGRACJA.md`, `doc/AUDYT.md`.

## Znane braki PoC
- Brak SRS, trybu egzaminu i słownika pojęć.
