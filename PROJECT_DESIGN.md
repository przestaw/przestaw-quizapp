# PROJECT_DESIGN — Przestaw QuizApp

Prototyp aplikacji do nauki z pytaniami quizowymi. Android, React Native (Expo).
Dokument opisuje **stan faktyczny** (v0.1.0) oraz **plan** (oznaczony jako PLAN). Jeśli coś jest planem, nie jest jeszcze w kodzie.

---

## 1. Budowa aplikacji

### 1.1 Warstwy

```
┌───────────────────────────────────────────────┐
│ Android (Gradle, moduł :app = katalog app/)        │  natywna powłoka, Hermes, bundle JS wbudowany także w debug
├───────────────────────────────────────────────┤
│ Expo + React Native 0.86 (TypeScript)         │
│  src/app/  ekrany, expo-router + prawy drawer │
│  src/   motyw, komponenty, logika, dane       │
└───────────────────────────────────────────────┘
        ▲ content.db (pytania i teoria) z content/test przez scripts/seed_content_db.py
```

- **Natywnie:** korzeń repo to jednocześnie projekt Gradle i JS. Natywny moduł to standardowe `app/` (`:app`), a trasy expo-router
  leżą w `src/app` (`app.json` → plugin `expo-router` z `root: "src/app"`). Taki układ jest potrzebny, bo autolinking Expo szuka
  `<root>/app/build.gradle`. `settings.gradle` ma ręcznie poprawione ścieżki (katalog roboczy autolinkingu, `--source-dir` = korzeń),
  a `app/build.gradle` ma `react { root = rootDir }`. `npx expo prebuild --clean` **nadpisałby** te poprawki — nie uruchamiać
  bez ponownego ich naniesienia.
- **JS:** Expo SDK 57, React 19, `expo-router` (routing plikowy), `@react-navigation/drawer`
  (menu po **prawej**), `react-native-reanimated/gesture-handler`, `@react-native-async-storage/async-storage`.

### 1.2 Nawigacja i ekrany (`app/`)

**Stan obecny w repo (`src/app/`):**

| Plik | Rola |
|---|---|
| `_layout.tsx` | `ContentGate` (czeka na bazę) + Drawer z prawej, nagłówek z ☰, ukryte trasy `course/[id]` (‹) i `quiz/[id]` (✕) |
| `index.tsx` | Start: XP, passa dni, rekord poprawnych z rzędu (`bestRun`), postęp na zapisanych kursach, szybki start do wyzwania i kursów |
| `courses.tsx` | Lista **kursów** z bazy (ikona, liczba modułów i pytań) |
| `course/[id].tsx` | Lista **modułów** kursu z podstawowym postępem i wejściem do quizu |
| `practice.tsx` | Ekran wyzwania z przyciskiem startu; dziś bez kolejki powtórek i bez ważenia losowania |
| `theory.tsx` | Teoria z bazy: rozdziały i karty → plansze; podgląd pełnoekranowy |
| `settings.tsx` | Język interfejsu (PL/EN), rozmiar lekcji (15/30/45/60) i wyzwania (5/10/15/20/30), kolor belek, `instantAnswer`, reset postępów |
| `quiz/[id].tsx` | Sesja quizu: lekcja z modułu albo wyzwanie `challenge`; stan resetowany po opuszczeniu ekranu |

**PLAN: planowane trasy i rozszerzenia ekranów**

| Ekran / rozszerzenie | Cel |
|---|---|
| Start / `index.tsx` | Karta dnia, maskotka, status powtórek i celu dziennego, szybki start do powtórek |
| `practice.tsx` | Wyzwanie z losowaniem ważonym A-Res wg `last_answered_at` + kolejka powtórek (`due_at <= dziś`) |
| `exam.tsx` | Tryb egzaminu: stała liczba pytań, zegar, brak oceny w trakcie testu, flagowanie pytań, protokół końcowy |
| `minigame.tsx` | Zręcznościowa minigra (ukryta, odblokowywana z karty dnia) |
| `theory.tsx` | Próbki dźwiękowe jako treść kursu oraz linki teoria ↔ pytanie |
| `settings.tsx` | Dźwięki interfejsu, powiadomienia, dodatkowe ustawienia profilu i powtórek |

### 1.3 Kod wspólny (`src/`)

**Stan obecny w repo:**

- `theme/theme.ts` — paleta (tło `#0B0B0F`, akcent `#7950F2`, stal `#1C3A4B`), `radius = 3` (kanciaste panele).
- `components/ui.tsx` — `Panel`, `SectionBar`, `Button`, `Stat`.
- `components/DbImage.tsx`, `QuizParts.tsx` — grafiki z SQLite; odpowiedzi tekstowe/graficzne/mieszane; uzasadnienie z grafikami.
- `db/` — `content.ts` (otwarcie i podmiana bazy), `repo.ts` (zapytania do `content.db`), `images.ts` (BLOB → `data:` URI lub XML, cache), `types.ts`, `contentVersion.ts` (generowany).
- `lib/progress.ts` — prosty magazyn postępów w AsyncStorage (`xp`, passa, `answered`, `bestRun`); `lib/useAsync.ts` — loader asynchroniczny.
- `lib/settings.ts` — ustawienia w AsyncStorage (`lang`, `lessonSize`, `challengeSize`, `accent`, `instantAnswer`, `enrolled`); `i18n/` — słowniki interfejsu (`pl.ts`, `en.ts`), kolejny język = nowy plik i wpis w `LANGS`.

**PLAN: moduły do dodania**

- `components/DayCard.tsx`, `MascotImage.tsx` — karta dnia z sentencją oraz maskotka.
- `components/GlossaryText.tsx` — podświetlanie terminów w pytaniach i wyjaśnieniach z dymkiem definicji.
- `db/user.ts` — baza użytkownika `user.db`.
- `lib/srs.ts` — silnik powtórek (drabinka stała `[1, 3, 8, 20, 50]`) i kolejka powtórek.
- Rozszerzenie `db/repo.ts` — algorytm A-Res i pobieranie sesji `review` / `exam`.

### 1.4 Przepływ quizu

**Stan obecny:**

1. `getLesson` zwraca z modułu `lessonSize` pytań (najpierw nieopanowane), `getChallenge` — `challengeSize` losowych pytań z zapisanych kursów; tylko ze statusem `published`.
2. Użytkownik wybiera opcje (pojedynczy/wielokrotny wybór) $\rightarrow$ „Sprawdź” lub automatyczna odpowiedź przy włączonym `instantAnswer` dla pytań jednokrotnych.
3. `recordAnswer(id, correct)` zapisuje prosty stan do AsyncStorage: `xp`, passa dni, rekord poprawnych z rzędu i `answered[id] = true/false`.
4. Po sprawdzeniu pokazywane są: werdykt, poprawne odpowiedzi, uzasadnienie z grafikami i `mnemonic`.
5. Ekran końcowy pokazuje dziś wyłącznie wynik `good / total` i przyciski „Jeszcze raz” / „Zakończ”.

**PLAN: przepływ docelowy**

1. Sesja ma rodzaj `lesson`, `challenge`, `review` albo `exam`.
2. Słownik terminów: terminy w treści pytania są podświetlane i klikalne, chyba że są na liście `glossary_suppress_until_answered`.
3. Dźwięki interfejsu: poprawna odpowiedź i błąd — wyciszane w ustawieniach.
4. Próbki dźwiękowe jako treść kursu działają niezależnie od wyciszenia efektów interfejsu.
5. Zapis w `user.db`:
   - powtórki: dobra odpowiedź $\rightarrow$ `streak_correct + 1`, interwał wg drabinki `[1, 3, 8, 20, 50]`; błędna $\rightarrow$ reset do 1 dnia.
   - grywalizacja: `+15 XP` za poprawną, `+2 XP` za błędną, aktualizacja passy i rekordu `bestRun`.
   - komunikat pod pytaniem: „Następna powtórka jutro” lub „za N dni”.
6. Ekran podsumowania: liczba utrwalonych pytań, animowany przyrost `+XP`, modal awansu rangi, bilans przesunięć powtórek i lista pytań błędnych.

### 1.5 Pipeline danych

| Skrypt | Wynik |
|---|---|
| `scripts/seed_content_db.py` (`npm run db:seed`) | `assets/db/content.db` + `src/db/contentVersion.ts` (pytania, teoria, grafiki w BLOB) |
| `scripts/make_test_assets.py` | grafiki testowe i branding (proste kształty), patrz `doc/MIGRACJA.md` |

Szczegóły seeda i obiegu poprawek: **`DB_CONTENT_PLAN.md`**. Poziomy, powtórki i wyzwania: **`GAMIFICATION_DESIGN.md`**.
Identyfikatory pytań/opcji to stabilne UUID z banku źródłowego — nie zmieniać, na nich opiera się zapis postępów.

---

## 2. Gdzie trzymane są dane (SQLite)

### 2.1 Stan obecny

| Dane | Gdzie | Uwagi |
|---|---|---|
| Treść: kursy → moduły → pytania → opcje | `assets/db/content.db` (SQLite, tylko do odczytu) | w APK; przy starcie kopiowana do katalogu bazy aplikacji, podmieniana po zmianie `content_version` |
| Grafiki pytań, odpowiedzi, uzasadnień, ikony kursów | tabela `images` (BLOB, dedup po sha256) | `DbImage`: rastry jako `data:` URI, SVG przez `SvgXml`. Opcjonalny wariant pytania na egzaminie: `question_exam_images` (zob. `DB_CONTENT_PLAN.md` §1.1). |
| Plansze teorii | tabele `theory_chapters`/`theory_figures` + `images` | rozdziały → karty → plansze z odwołaniem do przepisu i opisem alternatywnym |
| Postępy użytkownika | AsyncStorage, klucz `progress.v1` | `{ xp, streak, bestStreak, answered: {questionId: bool} }`, zapis po każdej odpowiedzi |

Dane w repozytorium to zestaw testowy `content/test/` (`seed.json`, `theory.json`).

### 2.2 Baza użytkownika `user.db` — PLAN

Postępy dalej w AsyncStorage; docelowo osobna, zapisywalna baza SQLite (migracje wersjonowane):

| Tabela | Cel | Zastępuje |
|---|---|---|
| `user_stats` (1 wiersz) | XP, poziom, passa, rekord, `last_active_date`, display_name, minigame_unlocked | AsyncStorage `progress.v1` |
| `question_state` (**nowa**) | powtórki i stan pytań: `streak_correct`, `last_correct`, `seen_count`, `wrong_count`, `last_answered_at`, `interval_days`, `due_at` | AsyncStorage `answered` |
| `answer_log` (**nowa**) | audyt odpowiedzi: `question_id, is_correct, chosen_options, answered_at, attempt_id` | — |
| `quiz_attempts` | wyniki podejść (`lesson`, `challenge`, `review`, `exam`) z czasem i punktacją | — |
| `daily_goals`, `daily_xp` | cele dzienne (ćwiczenia 1/2/3) oraz historia dzienna XP do wykresów | — |
| `settings` | ustawienia: język, rozmiar lekcji/wyzwania, akcent, dźwięki, powiadomienia | AsyncStorage `settings.v1` |

- `question_id` w `user.db` to UUID z `content.db` **bez klucza obcego** (bazy osobne) — spójność pilnuje kod.
- Aktualizacja treści nie kasuje postępów; „Wyzeruj postępy" = `DROP/CREATE` tylko `user.db`.
- Migracja jednorazowa z `progress.v1` → `question_state`/`user_stats`, potem usunięcie klucza.
- **Powtórki i losowanie wyzwania:** szczegółowe reguły (drabinka stała `[1, 3, 8, 20, 50]`, brak przycisków Hard/Easy, algorytm A-Res ważenia wg czasu `last_answered_at`) opisano w **`GAMIFICATION_DESIGN.md`** (§4 i §5).

Kroki: (1) `user.db` + migracje, (2) repozytoria pod istniejący hook `useProgress`, (3) migracja z AsyncStorage, (4) powtórki i wyzwanie A-Res.

---|---|---|
| `user_stats` (1 wiersz) | XP, passa, rekord, `last_activity_date`, ustawienia | AsyncStorage `progress.v1` |
| `answer_log` (**nowa**) | `question_id, correct, answered_at, session_id` | `answered` |
| `quiz_attempts`, `practice_sessions` | wyniki podejść | — |
| `review_cards` | SRS: `interval_days, ease_factor, next_review_date` (indeks po dacie) | — |
| `daily_goals`, `daily_xp` | cele dzienne i wykres XP | — |
| `settings`, `reports` | ustawienia; zgłoszenia błędów pytań | — |

- `question_id` w `user.db` to UUID z `content.db` **bez klucza obcego** (bazy osobne) — spójność pilnuje kod.
- Aktualizacja treści nie kasuje postępów; „Wyzeruj postępy" = `DROP/CREATE` tylko `user.db`.
- Migracja jednorazowa z `progress.v1` → `answer_log`/`user_stats`, potem usunięcie klucza.

Kroki: (1) `user.db` + migracje, (2) repozytoria `ProgressRepo` pod istniejący hook `useProgress`, (3) migracja z AsyncStorage, (4) SRS.

---

## 3. Znane braki i ryzyka

- **Build:** w tym stanie nie uruchamiano buildu natywnego (NDK/CMake); sprawdzono `tsc` i seed (`--strict`).
