# MIGRACJA — mapowanie przepisania aplikacji ŹRÓDŁO do BAZA

Dokument jest wejściem do kroku migracji ŹRÓDŁO na BAZA. „ŹRÓDŁO” oznacza aktualną aplikację (historia gałęzi `develop` do `e43b5ec`, 168 commitów), „BAZA” to to repozytorium.
Opisy commitów są neutralne (bez tematów commitów ŹRÓDŁO). Wiersze powstają w kolejności historii ŹRÓDŁO; po przerwie praca zaczyna się od pierwszego commita ŹRÓDŁO bez wiersza.

Stan: wiersze dla 10 z 168 commitów ŹRÓDŁO (plus commity BAZA bez odpowiednika w ŹRÓDŁO).

## 1. Mapowanie commitów ŹRÓDŁO na commity BAZA

Klasyfikacja: kod, treść, mieszany, dokumentacja, wersja. „Przegląd”: tak = `ponytail:ponytail-review` na diffie przed commitem. Data autora commita BAZA jest równa dacie autora commita ŹRÓDŁO (kolumna „Data ŹRÓDŁO”); commity bez odpowiednika w ŹRÓDŁO dostają datę ostatniego commita ŹRÓDŁO przed nimi.

| Commit ŹRÓDŁO | Data ŹRÓDŁO | Klasyfikacja | Commit BAZA | Przegląd | Uwagi audytu | Opis |
|---|---|---|---|---|---|---|
| ebd6286 | 2026-10-12 | treść | 3df7502 (`dane(test)`) | tak | — | Pierwszy zestaw treści i danych aplikacji (banki pytań, plansze, baza treści). Treść pominięta; zastąpiona zestawem testowym i generatorem grafik. |
| 8c36242 | 2026-10-12 | kod | a67b5a0 | tak | A-001 do A-017 | Szkielet aplikacji: powłoka natywna Gradle i Expo, ekrany (Start, Kursy, Moduły, Quiz, Wyzwania, Teoria, Ustawienia), baza treści i seed, postępy w pamięci trwałej, dokumentacja. |
| 4fba3d1 | 2026-10-12 | treść | ad9a968 (`dane(test)`) | tak | — | Rozdziały i plansze teorii w bazie treści oraz baza ze schematem 2. Treść pominięta; zastąpiona rozdziałami testowymi (3 rozdziały, 3 karty, 5 plansz) i generowanymi grafikami. |
| f3f614c | 2026-10-12 | kod | 19ed84b | tak | A-018 do A-024; A-002 | Ustawienia (język PL/EN, rozmiar lekcji i wyzwania, kolor belek), zapis na kursy, lekcja i wyzwanie, słowniki interfejsu, teoria czytana z bazy, schemat 2, usunięcie rejestru plansz i skryptu kopiującego, propozycja poziomów i powtórek. |
| 7fdd472 | 2026-10-12 | kod | 32c1f40 | tak | A-003 (naprawione), A-026 | Start: lista zapisanych kursów z postępem; licznik opanowanych liczony tylko z pytań zapisanych kursów. |
| 7de0a75 | 2026-10-12 | treść | — (pominięty) | tak | — | Słownik terminów wyciągnięty z oryginału (dane treści). Kod BAZA go nie używa. |
| 9832b87 | 2026-10-12 | kod | 1138abc | tak | A-025 | Ustawienie odpowiedzi po dotknięciu (domyślnie wyłączone), sekcja do rozpisania i plan słownika w dokumencie projektowym. Pominięty skrypt wyciągający słownik z oryginału. |
| e21fd07 | 2026-10-12 | dokumentacja | f494784 | tak | — | Opis maskotki w dokumencie projektowym: własna maskotka powstanie osobno, do tego czasu placeholder. |
| 413f041 | 2026-10-12 | kod | d37c4b9 | tak | A-027, A-028 | Poprawka błędu: passa w dniach nauki, rekord jako poprawne odpowiedzi z rzędu bez błędu, migracja starego zapisu postępów. |
| 9bde455 | 2026-10-12 | dokumentacja | fdca5c6 | tak | A-030, A-032 | Przepisane pliki projektowe: stan obecny i plan, powtórki, losowanie ważone, karta dnia, tryb egzaminu. Kamień v0.1.0 w ŹRÓDŁO. |
| — | 2026-10-12 | wersja | 7ccd17f | tak | — | Wersja 0.1.0 (bez odpowiednika w ŹRÓDŁO: tam wersje były niespójne). |

## 2. Słownik nazw ŹRÓDŁO → BAZA

| ŹRÓDŁO | BAZA | Uwagi |
|---|---|---|
| nazwa aplikacji, slug i nazwa projektu Gradle w ŹRÓDŁO | Przestaw QuizApp / `przestaw-quizapp` / `PrzestawQuizApp` | Nazwa repo pochodzi z polecenia sesji. |
| pakiet i `namespace` Androida w ŹRÓDŁO | `przestaw.learn.base` | Katalog źródeł Kotlin przeniesiony. |
| schemat linków aplikacji w ŹRÓDŁO | `przestawquizapp://` | `app.json` i manifest. |
| identyfikator banku źródłowego w ŹRÓDŁO (kilka banków) | `test` | Kolumna `courses.source_bank` i prefiks `source`/`source_ref`. |
| loader banku źródłowego w ŹRÓDŁO | `load_test_bank` | Czyta `content/test/seed.json`. |
| katalog surowych danych ŹRÓDŁO | `content/test/…` | Katalog danych testowych. |
| plansze teorii (zestaw 17 plansz w `8c36242`) | plansze testowe `plansza_testowa_N.png`, od v0.1.0 rozdziały teorii w `content/test/theory.json` | Rejestr `src/data/plansze.ts` usunięty w v0.1.0, jak w ŹRÓDŁO. |
| tytuł ekranu teorii i opis „Plansze PoC …” | „Plansze teorii” i „Plansze testowe wygenerowane skryptem.” | `src/app/theory.tsx`, od v0.1.0 `theory.note` w słownikach. |
| powitanie i opis na ekranie Start (tekst tematyczny, PL i EN) | „Cześć!” / „Hello!” i „Ucz się z pytaniami quizowymi.” / „Learn with quiz questions.” | `src/app/index.tsx`, od v0.1.0 `src/i18n/pl.ts`, `en.ts`. |
| opis źródła pytań w ustawieniach | „Pytania i plansze są zapisane w bazie SQLite w aplikacji.” | `src/app/settings.tsx` (`settings.dataDesc`). |
| nazwa i wersja w ekranie „O aplikacji” | „Przestaw QuizApp · v{wersja}” | `src/app/settings.tsx`. |
| `rights = 'original'` (domyślny status praw grafiki) | `rights = 'generated'` | `Ctx.add_image` w seedzie. |
| `content/theory_pl.json`, loader `load_theory_pl` | `content/test/theory.json`, loader `load_test_theory` | Kształt danych bez zmian (`lang`, `root`, `rights`, `chapters[]` z `children[]` i `figures[]`). |
| uwaga w teorii „Plansze PoC …” (PL i EN) | „Plansze testowe wygenerowane skryptem.” / „Test charts generated by a script.” | `src/i18n/pl.ts`, `en.ts` (`theory.note`). |
| rangi, nazwy póz maskotki i opisy ekranów w dokumencie projektowym | rangi neutralne (Nowicjusz … Legenda), neutralne nazwy póz i znaczników modułu | `GAMIFICATION_DESIGN.md`. Liczby (XP, poziomy, odstępy, wagi) bez zmian. |
| `legacy_kmp/` | (pominięty) | Stary szablon KMP/Compose, poza buildem. |

## 3. Dane testowe i generatory

Zestaw jest tematycznie neutralny i rośnie razem ze schematem. Leży w `content/test/`. Format wejściowy seeda (`seed.json`, `theory.json`) jest roboczy: najmniejszy JSON, którego potrzebują dane testowe.

| Kamień | Dane | Po co |
|---|---|---|
| v0.0.1 | 2 kursy (`pl` i `en`, w tym jeden `interactive`), 3 moduły (jeden bez pytań), 5 pytań (jednokrotny i wielokrotny wybór, podpowiedź, wyjaśnienie, pomoc pamięciowa, uwaga do odpowiedzi, grafika w pytaniu), 3 grafiki | lista kursów i modułów, stan „Wkrótce”, sesje modułu i losowe, opcje pojedyncze i wielokrotne |
| v0.0.1 | 2 plansze testowe (`content/test/plansze`) | ekran planszy i podgląd pełnoekranowy; usunięte w v0.1.0 razem ze skryptem `build_data.py` |
| v0.1.0 | 3 rozdziały teorii (`content/test/theory.json`): dwa z kartami (3 karty), jeden bez kart z planszą bezpośrednio w rozdziale; 5 plansz, część z odwołaniem do przepisu | drzewo rozdziałów, rozwijanie kart, podgląd planszy, plansza w rozdziale |
| v0.1.0 | 5 grafik `content/test/theory/*.png` (400×300) | grafiki plansz w bazie (BLOB) |

Generator `scripts/make_test_assets.py` (tylko biblioteka standardowa Pythona, własny zapis PNG, wynik deterministyczny) tworzy:

| Plik wyjściowy | Rozmiar | Zawartość |
|---|---|---|
| `content/test/images/course-icon-1.png`, `course-icon-2.png` | 96×96 | koło albo kwadrat na tle panelu |
| `content/test/images/question-1.png` | 320×240 | prostokąt z kołem |
| `content/test/theory/*.png` (od v0.1.0) | 400×300 | panel z kołami albo prostokątami |
| `assets/icon.png`, `splash-icon.png`, `android-icon-*.png`, `favicon.png` | 1024×1024 (favicon 48×48) | znak z dwóch kół w kolorach motywu |
| `app/src/main/res/mipmap-*/ic_launcher*.png`, `drawable-*/splashscreen_logo.png` | wg gęstości Androida | ten sam znak (PNG zamiast WebP) |

Pliki generowane przez seed (`assets/db/content.db`, `src/db/contentVersion.ts`) są zacommitowane razem z danymi (w v0.0.1 także `assets/plansze/*.png` i `src/data/plansze.ts` z `build_data.py`). Zawartość `content.db` zależy od `content/test/*.json` i grafik; poza polem `meta.built_at` jest odtwarzalna, a `CONTENT_VERSION` jest stały.

## 4. Klasyfikacja ścieżek ŹRÓDŁO (wstępna, wg specyfikacji)

| Ścieżka w ŹRÓDŁO | Decyzja | Uwagi |
|---|---|---|
| `package.json`, `package-lock.json`, `tsconfig.json`, `metro.config.js`, `app.json` | przepisz i uogólnij | nazwa, slug, scheme i pakiet z parametrów; wersja równa najbliższemu tagowi; lockfile przeniesiony, żeby zależności były te same |
| `app/`, `build.gradle`, `settings.gradle`, `gradle/`, `gradlew*`, `gradle.properties` | przepisz i uogólnij | pakiet zamieniony także w katalogu źródeł; ręczne poprawki Gradle zachowane; `local.properties` nie jest przenoszony; branding zastąpiony generowanym |
| `src/**` | przepisz i zneutralizuj | według pętli z promptu; `src/db/contentVersion.ts` generuje seed |
| `src/data/`, dane w `TheoryWidgets.tsx`, mapa w `src/audio/signals.ts` | usuń treść | zastępowane danymi testowymi tego samego kształtu |
| `db/schema_content.sql` | przepisz | komentarze z nazwami banków zastąpione neutralnymi |
| `scripts/seed_content_db.py` | przepisz i uogólnij | rdzeń zostaje, loadery treści ŹRÓDŁO pomijane |
| skrypty treści, audytu i walidacji (`import_*`, `build_*` poza ogólnymi, `colreg_*`, `export_*` itd.) | pomiń | zostają w ŹRÓDŁO |
| `e2e/` | przepisz i dostosuj | asercje na danych testowych |
| `doc/`, `README.md`, `CHANGELOG.md` | według pętli | bez planów treści i bez danych osobowych |
| `content/`, `RAW_resources/`, `assets/db/`, grafiki treści w `assets/`, `*.zip`, `dist/`, `build/` | pomiń | żaden commit BAZA nie może ich zawierać (poza `assets/db/content.db` i grafikami wygenerowanymi z danych testowych) |
| `legacy_kmp/` (stary szablon KMP/Compose, w ŹRÓDŁO do v0.2.3) | pomiń | brak w klasyfikacji specyfikacji; do potwierdzenia |

## 5. Pliki `src/`, `scripts/`, `db/` z ŹRÓDŁO na `e43b5ec`

Jeden wiersz na plik z ŹRÓDŁO na `e43b5ec` (102 pliki). „Pierwszy commit ŹRÓDŁO” to commit, który dodał plik. Decyzja „do ustalenia” oznacza plik jeszcze nieprzepisany; wiersze są uzupełniane przy kolejnych kamieniach. Pliki usunięte w ŹRÓDŁO przed `e43b5ec` nie mają tu wierszy; ich los opisuje mapowanie z sekcji 1.

| Plik w ŹRÓDŁO | Pierwszy commit ŹRÓDŁO | Decyzja | Plik w BAZA | Opis |
|---|---|---|---|---|
| `db/schema_content.sql` | 8c36242 | uogólniony | `db/schema_content.sql` | od a67b5a0; stan na v0.1.0 |
| `scripts/answer_labels.py` | 8882383 | do ustalenia | — |  |
| `scripts/apply_expert_decisions.py` | c3dd329 | do ustalenia | — |  |
| `scripts/audit_review_template.html` | db025b2 | do ustalenia | — |  |
| `scripts/build_audit_package.py` | c781c14 | do ustalenia | — |  |
| `scripts/build_audit_review_checklist.py` | db025b2 | do ustalenia | — |  |
| `scripts/build_buoy_cards.py` | 5b7116f | do ustalenia | — |  |
| `scripts/build_knot_library.py` | 8376475 | do ustalenia | — |  |
| `scripts/build_pl_course_structure.py` | 8882383 | do ustalenia | — |  |
| `scripts/build_question_theory_links.py` | 770b7b7 | do ustalenia | — |  |
| `scripts/check_content_free_code.py` | fb9a72a | do ustalenia | — |  |
| `scripts/check_content_version.py` | 40e5be9 | do ustalenia | — |  |
| `scripts/check_exam_queue.mjs` | a99c1d0 | do ustalenia | — |  |
| `scripts/check_fixture_db.mjs` | 3b68078 | do ustalenia | — |  |
| `scripts/check_user_logic.mjs` | 8212846 | do ustalenia | — |  |
| `scripts/colreg_maps.py` | d9a546b | do ustalenia | — |  |
| `scripts/content_free_exceptions.json` | fb9a72a | do ustalenia | — |  |
| `scripts/export_colreg_widgets_audit_html.py` | d9a546b | do ustalenia | — |  |
| `scripts/export_glossary_audit_html.py` | 3da0326 | do ustalenia | — |  |
| `scripts/export_links_audit.py` | 4f2ca1d | do ustalenia | — |  |
| `scripts/export_question_audit.py` | db025b2 | do ustalenia | — |  |
| `scripts/export_theory_en_audit_html.py` | c781c14 | do ustalenia | — |  |
| `scripts/extract_glossary_en.py` | 9832b87 | do ustalenia | — |  |
| `scripts/extract_minigame_ref.py` | 3fd26be | do ustalenia | — |  |
| `scripts/generate_branding.py` | 8882383 | do ustalenia | — |  |
| `scripts/generate_ui_audio.py` | 4d51727 | do ustalenia | — |  |
| `scripts/image_assets.py` | 8882383 | do ustalenia | — |  |
| `scripts/import_coach_log.py` | 2cec0a3 | do ustalenia | — |  |
| `scripts/import_colreg_theory.py` | fc47d17 | do ustalenia | — |  |
| `scripts/load_polish_content.py` | 8882383 | do ustalenia | — |  |
| `scripts/make_fixture_db.py` | 3b68078 | do ustalenia | — |  |
| `scripts/make_theory_icons.py` | 1ab52a9 | do ustalenia | — |  |
| `scripts/prepare_pl_audit.py` | 8882383 | do ustalenia | — |  |
| `scripts/requirements.txt` | 8882383 | do ustalenia | — |  |
| `scripts/search_question_references.py` | db025b2 | do ustalenia | — |  |
| `scripts/seed_content_db.py` | 8c36242 | uogólniony | `scripts/seed_content_db.py` | od a67b5a0; stan na v0.1.0 |
| `scripts/test_answer_labels.py` | 8882383 | do ustalenia | — |  |
| `scripts/test_glossary_pl.py` | 727b492 | do ustalenia | — |  |
| `scripts/test_image_assets.py` | 8882383 | do ustalenia | — |  |
| `scripts/test_pl_course_structure.py` | 8882383 | do ustalenia | — |  |
| `scripts/test_polish_content.py` | 8882383 | do ustalenia | — |  |
| `scripts/test_question_theory_links.py` | a99c1d0 | do ustalenia | — |  |
| `scripts/test_seed_content_db.py` | 8882383 | do ustalenia | — |  |
| `scripts/test_vessel_scenes.py` | eb096a3 | do ustalenia | — |  |
| `scripts/vessel_scenes.py` | eb096a3 | do ustalenia | — |  |
| `src/app/_layout.tsx` | 8c36242 | przepisany | `src/app/_layout.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/card/[id].tsx` | 966b65e | do ustalenia | — |  |
| `src/app/course/[id].tsx` | 8c36242 | przepisany | `src/app/course/[id].tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/courses.tsx` | 8c36242 | przepisany | `src/app/courses.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/index.tsx` | 8c36242 | przepisany | `src/app/index.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/practice.tsx` | 8c36242 | przepisany | `src/app/practice.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/quiz/[id].tsx` | 8c36242 | przepisany | `src/app/quiz/[id].tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/related/[questionId].tsx` | 3138bc4 | do ustalenia | — |  |
| `src/app/section/[id].tsx` | e58da6b | do ustalenia | — |  |
| `src/app/settings.tsx` | 8c36242 | przepisany | `src/app/settings.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/app/theory.tsx` | 8c36242 | przepisany | `src/app/theory.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/audio/AudioEffects.tsx` | 4d51727 | do ustalenia | — |  |
| `src/audio/player.ts` | 4d51727 | do ustalenia | — |  |
| `src/audio/policy.ts` | 4d51727 | do ustalenia | — |  |
| `src/audio/sounds.ts` | 798a49f | do ustalenia | — |  |
| `src/components/CoachCard.tsx` | 798a49f | do ustalenia | — |  |
| `src/components/ContentGate.tsx` | 8c36242 | przepisany | `src/components/ContentGate.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/components/DbImage.tsx` | 8c36242 | przepisany | `src/components/DbImage.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/components/GlossaryText.tsx` | 45bc05a | do ustalenia | — |  |
| `src/components/MascotImage.tsx` | 100f2be | do ustalenia | — |  |
| `src/components/ProfileCard.tsx` | 45bc05a | do ustalenia | — |  |
| `src/components/QuizParts.tsx` | 8c36242 | przepisany | `src/components/QuizParts.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/components/ResultView.tsx` | 100f2be | do ustalenia | — |  |
| `src/components/TheoryLinks.tsx` | 636f9de | do ustalenia | — |  |
| `src/components/TheoryViews.tsx` | 3138bc4 | do ustalenia | — |  |
| `src/components/TheoryWidgets.tsx` | 6da8397 | do ustalenia | — |  |
| `src/components/ui.tsx` | 8c36242 | przepisany | `src/components/ui.tsx` | od a67b5a0; stan na v0.1.0 |
| `src/db/content.ts` | 8c36242 | przepisany | `src/db/content.ts` | od a67b5a0; stan na v0.1.0 |
| `src/db/contentVersion.ts` | ebd6286 | przepisany | `src/db/contentVersion.ts` | od 3df7502; stan na v0.1.0 |
| `src/db/images.ts` | 8c36242 | przepisany | `src/db/images.ts` | od a67b5a0; stan na v0.1.0 |
| `src/db/repo.ts` | 8c36242 | przepisany | `src/db/repo.ts` | od a67b5a0; stan na v0.1.0 |
| `src/db/types.ts` | 8c36242 | przepisany | `src/db/types.ts` | od a67b5a0; stan na v0.1.0 |
| `src/i18n/en.ts` | f3f614c | przepisany | `src/i18n/en.ts` | od 19ed84b; stan na v0.1.0 |
| `src/i18n/index.ts` | f3f614c | przepisany | `src/i18n/index.ts` | od 19ed84b; stan na v0.1.0 |
| `src/i18n/pl.ts` | f3f614c | przepisany | `src/i18n/pl.ts` | od 19ed84b; stan na v0.1.0 |
| `src/learning/coach.ts` | 798a49f | do ustalenia | — |  |
| `src/learning/exam.ts` | 519cedf | do ustalenia | — |  |
| `src/learning/examQueue.ts` | ac9df56 | do ustalenia | — |  |
| `src/learning/glossary.ts` | 100f2be | do ustalenia | — |  |
| `src/learning/index.ts` | 8212846 | do ustalenia | — |  |
| `src/learning/options.ts` | 8882383 | do ustalenia | — |  |
| `src/lib/leaveGuard.ts` | ac9df56 | do ustalenia | — |  |
| `src/lib/lightRhythm.ts` | b7144c7 | do ustalenia | — |  |
| `src/lib/quizKeep.ts` | 636f9de | do ustalenia | — |  |
| `src/lib/settings.ts` | f3f614c | przepisany | `src/lib/settings.ts` | od 19ed84b; stan na v0.1.0 |
| `src/lib/theory.ts` | 966b65e | do ustalenia | — |  |
| `src/lib/useAsync.ts` | 8c36242 | przepisany | `src/lib/useAsync.ts` | od a67b5a0; stan na v0.1.0 |
| `src/theme/color.ts` | 7e81bd8 | do ustalenia | — |  |
| `src/theme/theme.ts` | 8c36242 | przepisany | `src/theme/theme.ts` | od a67b5a0; stan na v0.1.0 |
| `src/user/ares.ts` | 8212846 | do ustalenia | — |  |
| `src/user/events.ts` | 8212846 | do ustalenia | — |  |
| `src/user/repo.ts` | 8212846 | do ustalenia | — |  |
| `src/user/schema.ts` | 8212846 | do ustalenia | — |  |
| `src/user/srs.ts` | 8212846 | do ustalenia | — |  |
| `src/user/stats.ts` | 8212846 | do ustalenia | — |  |
| `src/user/summary.ts` | 100f2be | do ustalenia | — |  |
| `src/user/xp.ts` | 8212846 | do ustalenia | — |  |

Przepisane dotąd: 25 z 102.

## 6. Niezgodności specyfikacji z historią ŹRÓDŁO

- Opis kamienia v0.0.1 w specyfikacji wymienia wybór koloru wiodącego i przełącznik PL/EN, ale ich nie ma w `8c36242`; dochodzą w `f3f614c` (kamień v0.1.0). Opis pochodzi z wpisu ŹRÓDŁO obejmującego v0.0.1–v0.1.0.
- Opis kamienia v0.0.1 mówi o 35 planszach, a `src/data/plansze.ts` w `8c36242` listuje 17. Dane i tak są pomijane; 35 plansz pojawia się w opisie bazy po `4fba3d1`.
- Specyfikacja wymaga określenia „decyzja Przemka” w statusie audytu, a zarazem zakazuje imion w BAZA. Przyjęto „decyzja właściciela”.
- W ŹRÓDŁO wersje aplikacji są niespójne: `package.json` ma `1.0.0`, `app.json` i `versionName` mają `0.1.0` (tag ŹRÓDŁO `v0.1.0`). BAZA ustawia wszędzie wersję tagu.
- `legacy_kmp/` (stary szablon KMP/Compose, usunięty w ŹRÓDŁO w `db025b2`) nie występuje w klasyfikacji ścieżek specyfikacji; w BAZA jest pominięty.
