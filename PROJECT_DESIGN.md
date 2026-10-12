# PROJECT_DESIGN — Przestaw QuizApp

Prototyp aplikacji do nauki z pytaniami quizowymi. Android, React Native (Expo).
Dokument opisuje **stan faktyczny** (v0.0.1) oraz **plan** (oznaczony jako PLAN). Jeśli coś jest planem, nie jest jeszcze w kodzie.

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

| Plik | Rola |
|---|---|
| `_layout.tsx` | `ContentGate` (czeka na bazę) + Drawer z prawej, nagłówek z ☰, ukryte trasy `course/[id]` (‹) i `quiz/[id]` (✕) |
| `index.tsx` | Start: XP, passa, rekord, postęp ogólny, szybki start |
| `courses.tsx` | Lista **kursów** z bazy (ikona, liczba modułów i pytań) |
| `course/[id].tsx` | Lista **modułów** kursu z postępem; losowe pytania z kursu |
| `practice.tsx` | Wyzwanie: losowe pytania z zapisanych kursów (miejsce na SRS/egzamin — PLAN) |
| `theory.tsx` | Teoria z bazy: rozdziały i karty → plansze; podgląd pełnoekranowy |
| `settings.tsx` | Język interfejsu (PL/EN), rozmiar lekcji (15/30/45/60) i wyzwania (5/10/15/20/30), kolor belek (7 predefiniowanych), reset postępów |
| `quiz/[id].tsx` | Sesja quizu: lekcja z modułu, `challenge` (zapisane kursy) albo `challenge:<courseId>`; stan resetowany po opuszczeniu ekranu |

### 1.3 Kod wspólny (`src/`)

- `theme/theme.ts` — paleta (tło `#0B0B0F`, akcent `#7950F2`, stal `#1C3A4B`), `radius = 3` (kanciaste panele).
- `components/ui.tsx` — `Panel`, `SectionBar`, `Button`, `Stat`.
- `components/DbImage.tsx`, `QuizParts.tsx` — grafiki z SQLite; odpowiedzi tekstowe/graficzne/mieszane; uzasadnienie z grafikami.
- `db/` — `content.ts` (otwarcie i podmiana bazy), `repo.ts` (zapytania), `images.ts` (BLOB → `data:` URI, cache), `types.ts`, `contentVersion.ts` (generowany).
- `lib/progress.ts` — magazyn postępów (patrz 2.1); `lib/useAsync.ts` — loader asynchroniczny.
- `lib/settings.ts` — ustawienia (AsyncStorage `settings.v1`: język, rozmiary sesji, kolor belek, zapisane kursy); `i18n/` — słowniki interfejsu (`pl.ts`, `en.ts`), kolejny język = nowy plik i wpis w `LANGS`.

### 1.4 Przepływ quizu

1. `getLesson` zwraca z modułu `lessonSize` pytań (najpierw nieopanowane), `getChallenge` — `challengeSize` losowych pytań z zapisanych kursów; tylko `status = 'published'`.
2. Użytkownik wybiera opcje (pojedynczy/wielokrotny wybór — `type = 'multi'`).
3. „Sprawdź" → `isCorrect` (zbiór wybranych == zbiór poprawnych) → `recordAnswer(id, correct)`: +10 XP / +2 XP, passa.
4. Wyświetlane: werdykt, uzasadnienie z grafikami, `mnemonic`; grafika pytania i grafiki odpowiedzi z `images` (SQLite).
5. Podsumowanie wyniku, „Jeszcze raz".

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
| Grafiki pytań, odpowiedzi, uzasadnień, ikony kursów | tabela `images` (BLOB, dedup po sha256) | `DbImage` → `data:` URI; opcja i uzasadnienie mogą mieć grafikę |
| Plansze teorii | tabele `theory_chapters`/`theory_figures` + `images` | rozdziały → karty → plansze z odwołaniem do przepisu i opisem alternatywnym |
| Postępy użytkownika | AsyncStorage, klucz `progress.v1` | `{ xp, streak, bestStreak, answered: {questionId: bool} }`, zapis po każdej odpowiedzi |

Dane w repozytorium to zestaw testowy `content/test/` (`seed.json`, `theory.json`).

### 2.2 Baza użytkownika `user.db` — PLAN

Postępy dalej w AsyncStorage; docelowo osobna, zapisywalna baza (migracje wersjonowane):

| Tabela | Cel | Zastępuje |
|---|---|---|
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
