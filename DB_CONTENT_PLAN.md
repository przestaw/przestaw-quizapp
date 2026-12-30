# DB_CONTENT_PLAN — baza treści i obieg poprawek

Dokument uzupełnia `PROJECT_DESIGN.md`. Część „Stan" opisuje to, co **jest w kodzie**; część „Plan" — to, co dopiero ma powstać.

---

## 1. Stan: baza treści `content.db`

### 1.1 Model danych (`db/schema_content.sql`)

```
courses 1──N modules 1──N questions 1──N answer_options
                              │  │
                              │  └─N explanation_images ──► images
                              └─ image_id ───────────────► images
answer_options.image_id ───────────────────────────────► images
courses.icon_image_id / hero_image_id ─────────────────► images
questions 1──N review_issues, question_revisions   (obieg poprawek, sekcja 2)
meta (schema_version, content_version, built_at)
```

| Tabela | Uwagi |
|---|---|
| `courses` | `lang` (`en`/`pl`), `source_bank` (identyfikator banku, w zestawie testowym `test`), `kind` (`quiz`/`interactive`/`lesson`), ikona i hero jako `images.id` |
| `modules` | `kind`, `skills` (JSON), opcjonalny `image_id` |
| `questions` | treść + `status`, `key_status`, `source_ref`, `explanation_sources` (JSON), `revision`, `updated_at` |
| `answer_options` | **`text` może być NULL** — odpowiedź może być samą grafiką (`image_id`) albo tekstem z grafiką; `CHECK (text IS NOT NULL OR image_id IS NOT NULL)` |
| `explanation_images` | dowolna liczba grafik pod tekstem uzasadnienia, z `caption` i `alt_text`, w kolejności `sort_order` |
| `theory_chapters` / `theory_figures` | **teoria**: drzewo rozdziałów (`parent_id`) i plansze (`image_id` → `images`, `rule_ref`, `alt_text`, `status`). Treść w `content/test/theory.json`, ładowana przez `load_test_theory` |
| `images` | **BLOB w SQLite**; `sha256 UNIQUE` (ten sam plik = jeden wiersz), `mime`, `width/height`, `alt_text`, `source`, `rights` |

Grafiki są obsługiwane w trzech miejscach: **pytanie**, **odpowiedź**, **uzasadnienie** (+ ikona/hero kursu).

**Opcjonalny wariant egzaminacyjny.** Importer może dodać do bazy v14 tabelę
`question_exam_images(question_id TEXT PRIMARY KEY REFERENCES questions(id), image_id INTEGER NOT NULL REFERENCES images(id))`.
W `images` zapisuje oryginalny SVG jako BLOB UTF-8 z `mime = 'image/svg+xml'`, `width` i `height`.
`buildExam` pobiera pytania przez `getQuestionsByIds(ids, { exam: true })`. Brak tabeli lub wpisu oznacza zwykłą
grafikę z `questions.image_id`, tak jak w lekcji, powtórce, wyzwaniu i eksporcie Anki. Oba warianty mają ten sam
opis `questions.image_alt_text`. Grafiki uzasadnienia (`explanation_images`) pojawiają się dopiero w wyniku egzaminu.

Pole `glossary_suppress_until_answered` jest już w tabeli `questions`, ale osobna tabela słownika `glossary_terms` i dymki definicji są nadal elementem planu, nie stanu obecnego. Szczegóły: `GAMIFICATION_DESIGN.md` §12.

### 1.2 Seed: `scripts/seed_content_db.py` (`npm run db:seed`)

```
content/test/{seed.json, images/…}  ──►  loader  ──►  assets/db/content.db
db/schema_content.sql ──────────────►  (schemat)       src/db/contentVersion.ts
content/corrections/*.json ─────────►  (poprawki, sekcja 2)
```

1. Tworzy bazę od zera z `db/schema_content.sql`.
2. Wywołuje loadery z listy `LOADERS` (dziś `load_test_bank` i `load_test_theory`). Loader wstawia kursy/moduły/pytania/opcje i rejestruje grafiki przez `ctx.add_image()` (dedup po sha256, wymiary z nagłówka PNG/JPEG, ostrzeżenie przy braku pliku).
3. Nakłada poprawki z `content/corrections/`.
4. Waliduje: ≥2 opcje, ≥1 poprawna, `single` = dokładnie 1 poprawna, `PRAGMA foreign_key_check`. `--strict` kończy błędem przy ostrzeżeniach.
5. Zapisuje `meta`, `PRAGMA user_version`, `VACUUM` i `src/db/contentVersion.ts` (hash treści).

Wynik dla zestawu testowego: **2 kursy, 3 moduły, 5 pytań, 13 opcji, 3 rozdziały teorii najwyższego poziomu (5 plansz), 8 grafik, ok. 0,2 MB**. Wszystkie pytania mają `status = published`.

### 1.3 Aplikacja (`src/db/`)

| Plik | Rola |
|---|---|
| `content.ts` | otwiera `content.db`; gdy `meta.content_version` ≠ `CONTENT_VERSION`, **podmienia bazę** z assetu (`importDatabaseFromAssetAsync`, `forceOverwrite`) |
| `repo.ts` | `getCourses/getModules/getLesson/getChallenge/getTotals/getTheory…`; aplikacja pokazuje tylko `status = 'published'` |
| `images.ts` | czyta BLOB jako XML UTF-8 dla `SvgXml` lub `data:` URI dla rastrów, cache LRU (80), hook `useDbImage` |
| `components/DbImage.tsx` | wyświetla grafikę z zachowaniem proporcji (`width/height` z bazy), stan ładowania i „Brak grafiki" |
| `components/QuizParts.tsx` | `OptionCard` (tekst / grafika / oba + `feedback`), `ExplanationBlock` (tekst + grafiki z podpisami) |
| `components/ContentGate.tsx` | ekran „Przygotowuję bazę…" przy pierwszym starcie (kopiowanie assetu) |

Nawigacja odzwierciedla drzewo: **Kursy → Moduły kursu → Quiz** (`courses.tsx`, `course/[id].tsx`, `quiz/[id].tsx`);
sesja to lekcja z modułu, `challenge` (zapisane kursy) albo `challenge:<courseId>`.

### 1.4 Ograniczenia obecnej wersji

- Postępy nadal w AsyncStorage (`user.db` — dalej w planie, `PROJECT_DESIGN.md` §2.2).
- Rastry ładowane jako `data:` URI — wystarcza dla małych grafik (≤ ~300 KB).
- Przy zmianie treści użytkownik pobiera nową aplikację (baza jest w APK); aktualizacja OTA bazy — poza zakresem.
- W tym stanie sprawdzono `tsc` i seed (`--strict`); aplikacji nie uruchamiano na urządzeniu.

---

## 2. Plan: obieg poprawek po walidacji

### 2.1 Zasady

1. **Jedno źródło prawdy:** dane źródłowe (nie edytujemy ich w bazie) + `content/corrections/*.json` (poprawki). `content.db` jest **zawsze odtwarzalna** (`npm run db:seed`) — nie edytujemy jej ręcznie.
2. Każda poprawka jest **jawna i śledzona**: kto, kiedy, dlaczego, co się zmieniło (`question_revisions`).
3. Aplikacja pokazuje wyłącznie `published`. Pytanie pojawia się w quizie dopiero po zatwierdzeniu.
4. Poprawka nie niszczy postępów użytkownika (osobna `user.db`, klucz = id pytania).

### 2.2 Statusy pytania

```
imported ──► needs_review ──► in_correction ──► validated ──► published
                 ▲                                              │
                 └──────── zgłoszony błąd / nowa weryfikacja ───┘
blocked  (brak klucza lub wątpliwa treść — nie wchodzi do aplikacji, dopóki ktoś go nie odblokuje)
```

| Status | Znaczenie | W aplikacji |
|---|---|---|
| `imported` | świeżo załadowane, bez oceny | nie |
| `needs_review` | są otwarte pozycje w `review_issues` | nie |
| `in_correction` | recenzent pracuje nad poprawką | nie |
| `validated` | poprawka zrobiona i sprawdzona merytorycznie | nie (czeka na wydanie) |
| `published` | zatwierdzone do wydania | **tak** |
| `blocked` | brak klucza / sprzeczne źródła | nie |

Rozdział `validated` ↔ `published` pozwala zebrać partię poprawek i wydać je razem.

### 2.3 Przepływ krok po kroku

1. **Wykrycie** — źródła zgłoszeń: audyt skryptowy (`validate()`), uwagi recenzenta, zgłoszenia z aplikacji (2.5). Zgłoszenia trafiają do `review_issues` (kategoria + opis).
2. **Triage** — lista otwartych: `SELECT category, COUNT(*) FROM review_issues WHERE status='open' GROUP BY 1`.
3. **Poprawka** — recenzent tworzy plik `content/corrections/<data>_<partia>.json`:

```json
[
  {
    "question_id": "<uuid pytania>",
    "set": { "explanation": "Poprawione uzasadnienie…", "status": "validated" },
    "options": { "<uuid opcji>": { "is_correct": 1 }, "<uuid innej opcji>": { "is_correct": 0 } },
    "resolve": ["missing_explanation"],
    "reason": "Powód poprawki; źródło: …",
    "author": "inicjały"
  }
]
```
   Dozwolone pola pytania: `text, type, difficulty, hint, explanation, mnemonic, status, image_alt_text, key_status`;
   opcji: `text, is_correct, feedback, image_alt_text, sort_order` (lista w skrypcie).
4. **Seed** — `npm run db:seed`: nakłada poprawki w kolejności nazw plików, podbija `revision`, zapisuje `question_revisions` (stare/nowe wartości, powód, autor), zamyka wskazane `review_issues`, liczy nowy `content_version`.
5. **Kontrola** — `--strict` (spójność kluczy), raport statusów w wyjściu skryptu, przegląd diffu pliku poprawek; dla pytań z grafiką — oględziny w aplikacji.
6. **Publikacja** — druga partia (lub ten sam plik) ustawia `status: "published"`. Build aplikacji z nowym `content_version` podmienia `content.db` przy starcie; `user.db` zostaje.
7. **Zamknięcie** — `review_issues.status = resolved` z `resolution`; historia zostaje w `question_revisions`.

### 2.4 Zmiany grafik

- Podmiana lub nowa grafika: nowy plik w katalogu danych + pole `"images"` w pliku poprawek *(do dopisania w skrypcie: `set_image`, `add_option_image`, `add_explanation_image`)*; sha256 gwarantuje brak duplikatów.
- Grafiki generowane skryptem: poprawka = zmiana w generatorze i ponowny seed; **nie** edytujemy gotowego pliku.

### 2.5 Zgłoszenia z aplikacji (później)

- Przycisk „Zgłoś błąd" przy pytaniu zapisuje w `user.db` (`reports`: `question_id`, `revision`, komentarz, data).
- Eksport/„Udostępnij" JSON → import do `review_issues`; pytanie wraca do `needs_review` (poprawką `status`), jeśli recenzent uzna zgłoszenie za zasadne.

### 2.6 Do zrobienia w skrypcie (obieg)

| Zadanie | Priorytet |
|---|---|
| `set_image` / `add_option_image` / `add_explanation_image` w poprawkach | PLAN |
| walidacja poprawek: nieznane pole → błąd (dziś ostrzeżenie), `status → published` tylko gdy brak otwartych `review_issues` | PLAN |
| polecenie `--report` (statusy, otwarte zgłoszenia wg kategorii/banku) | PLAN |
| tryb redakcyjny w aplikacji (flaga w Ustawieniach pokazująca `validated`/`needs_review` z plakietką) | PLAN |
