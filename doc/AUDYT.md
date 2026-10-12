# AUDYT — przepisanie aplikacji commit po commicie

Audyt zbiera uwagi z przeglądu każdego przepisanego commita (`ponytail:ponytail-review`), z przeglądu każdego kamienia (`code-review`, poziom `medium`),
z własnego odczytu przy przepisywaniu oraz (na końcu pracy) z `ponytail:ponytail-audit`. Opisy są neutralne: bez treści i bez danych osobowych.
Uwagi do kodu odziedziczonego po ŹRÓDŁO nie są naprawiane w BAZA (historia zostaje 1:1); naprawa następuje tam, gdzie naprawił ją ŹRÓDŁO.

## Podsumowanie

Uwag razem: **33**.

| Status | Liczba |
|---|---|
| otwarte | 28 |
| naprawione w ŹRÓDŁO | 3 |
| uproszczone w BAZA | 2 |
| naprawione w BAZA (decyzja właściciela) | 0 |

| Kategoria | Liczba | w tym otwarte |
|---|---|---|
| błąd | 18 | 15 |
| bezpieczeństwo | 2 | 2 |
| brak testu | 3 | 3 |
| wydajność | 1 | 1 |
| zbędny kod | 5 | 3 |
| architektura | 1 | 1 |
| dokumentacja | 3 | 3 |

| Waga | Liczba | w tym otwarte |
|---|---|---|
| krytyczna | 0 | 0 |
| ważna | 7 | 6 |
| drobna | 26 | 22 |

Otwarte krytyczne: brak.

Status „otwarte” oznacza wejście do decyzji i do kroku migracji. Statusy: „otwarte”, „naprawione w ŹRÓDŁO” (z hashem commita ŹRÓDŁO i BAZA), „uproszczone w BAZA”, „naprawione w BAZA (decyzja właściciela)”.

## Kamień v0.0.1 — PoC

### Przeglądy

| Commit ŹRÓDŁO | Commit BAZA | Przegląd | Wynik |
|---|---|---|---|
| ebd6286 | 3df7502 | ponytail:ponytail-review | 1 uwaga własna (generator bez samokontroli), poprawiona przed commitem: asercja kształtu wiersza w `png()`. |
| 8c36242 | a67b5a0 | ponytail:ponytail-review | Brak uwag do przepisania. Uwagi do kodu odziedziczonego: A-001 do A-015. |
| kamień | 3df7502..a67b5a0 | code-review (medium) | 10 uwag: 4 dublują własny odczyt (A-001, A-002, A-005, A-006), 6 nowych (A-009 do A-014). Skill uruchomił się w katalogu ŹRÓDŁO, więc zakres i ścieżkę BAZA podano w poleceniu. |

### Uwagi

| ID | Commit ŹRÓDŁO → BAZA | Miejsce | Kategoria | Waga | Opis | Źródło | Status |
|---|---|---|---|---|---|---|---|
| A-001 | 8c36242 → a67b5a0 | `src/lib/progress.ts:28,33` | błąd | ważna | Błąd odczytu zapisanych postępów jest połykany (`catch {}`), a błąd zapisu (`.catch(() => {})`) jest ignorowany. Przy uszkodzonej wartości w pamięci trwałej aplikacja pokazuje pusty stan, a pierwsza odpowiedź nadpisuje zapisane dane. Użytkownik nie dostaje żadnego komunikatu. | odczyt; code-review | otwarte |
| A-002 | 8c36242 → a67b5a0 | `src/lib/progress.ts:22-46` | błąd | ważna | `load()` ustawia znacznik `loaded` przed odczytem, a `recordAnswer` i `resetProgress` nie czekają na koniec odczytu. Ekran quizu nie używa `useProgress`, więc gdy quiz otwiera się jako pierwszy ekran (np. przez link ze schematem aplikacji), pierwsza odpowiedź zapisuje pusty stan z jedną odpowiedzią i nadpisuje zapisane postępy. Stan po f3f614c: ekran quizu woła `loadProgress()` przed wczytaniem sesji, więc quiz otwarty jako pierwszy czeka na odczyt. Pozostały wyścig opisuje A-020. | code-review; odczyt | naprawione w ŹRÓDŁO (f3f614c → 19ed84b) |
| A-003 | 8c36242 → a67b5a0 | `src/app/index.tsx:13-14,30` | błąd | drobna | Licznik „Opanowane” liczy poprawne odpowiedzi z zapisanych postępów, także dla pytań, których po zmianie treści już nie ma, a mianownik liczy bieżące pytania opublikowane. Po aktualizacji treści tekst może pokazać więcej niż suma (np. 30 / 25). Pasek jest ucinany do 100%, tekst nie. Stan po 7fdd472: licznik i mianownik liczone z pytań zapisanych kursów. | odczyt | naprawione w ŹRÓDŁO (7fdd472 → 32c1f40) |
| A-004 | 8c36242 → a67b5a0 | `src/db/content.ts:23-26` | błąd | ważna | Podmiana bazy treści (`forceOverwrite`) nie usuwa plików `-wal` i `-shm` poprzedniej bazy i nie obsługuje uszkodzonej bazy, więc po aktualizacji aplikacja może nie otworzyć bazy treści. To hipoteza, niezweryfikowana na urządzeniu; ŹRÓDŁO opisuje naprawę tego obszaru w jednej z kolejnych wersji. | odczyt | otwarte |
| A-005 | 8c36242 → a67b5a0 | `app/build.gradle:113,118` | bezpieczeństwo | ważna | Wydanie (`release`) jest podpisywane kluczem debugowym z repozytorium (`app/debug.keystore`, hasło publiczne). Każdy może podpisać zmodyfikowany pakiet tym samym kluczem. Klucz jest standardowym kluczem szablonu Androida, bez danych osobowych, więc nie ma wycieku, ale taki pakiet nie nadaje się do dystrybucji. | odczyt; code-review | otwarte |
| A-006 | 8c36242 → a67b5a0 | `app/src/main/AndroidManifest.xml:3-6,14` | bezpieczeństwo | drobna | Manifest deklaruje uprawnienia, których kod w `src/` nie używa (`SYSTEM_ALERT_WINDOW`, `VIBRATE`, odczyt i zapis pamięci zewnętrznej), a `allowBackup="true"` włącza kopię zapasową skopiowanej bazy treści. Uprawnienia pochodzą z szablonu; `SYSTEM_ALERT_WINDOW` jest potrzebne tylko w wariantach debugowych. | odczyt; code-review | otwarte |
| A-007 | 8c36242 → a67b5a0 | `scripts/build_data.py:20` | błąd | drobna | Gdy katalog źródłowy plansz nie istnieje, `glob` zwraca pustą listę i skrypt cicho generuje pusty rejestr plansz (`plansze=0`) zamiast błędu. Ekran teorii pokazuje wtedy pustą listę bez żadnego komunikatu. Skrypt został usunięty w f3f614c; plansze ładuje seed z danych. | odczyt | naprawione w ŹRÓDŁO (f3f614c → 19ed84b) |
| A-008 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:137-199; src/db/repo.ts:146` | brak testu | ważna | Nakładanie poprawek (`apply_corrections`, zapis historii zmian), walidacja pytań (`validate`) i ocena odpowiedzi (`isCorrect`) nie mają żadnego testu. Błąd w którymkolwiek z nich zmienia treść lub wynik quizu bez sygnału. W tym punkcie jedynym checkiem jest `tsc`. Po f3f614c dochodzą `getLesson`, `getChallenge` i `sanitize` (A-023). | odczyt | otwarte |
| A-009 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:225-270` | błąd | drobna | Seed zapisuje `content.db` i `contentVersion.ts` przed sprawdzeniem ostrzeżeń, a wynik `validate()` nie jest używany. Z `--strict` skrypt kończy się kodem 1, ale niepoprawna baza i nowa wersja treści są już w drzewie roboczym i można je zacommitować. Bez `--strict` błędy walidacji nie przerywają budowy. | code-review | otwarte |
| A-010 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:127` | błąd | drobna | Loader czyta `o["text"]` bez `get` i nie wstawia `answer_options.image_id` ani `explanation_images`, choć schemat, `repo.ts` i `OptionCard` obsługują odpowiedzi-obrazy i obrazy w uzasadnieniu. Opcja bez tekstu przerywa budowę błędem `KeyError`, a żadne dane nie mogą dotrzeć do tych ścieżek widoku. | code-review | otwarte |
| A-011 | 8c36242 → a67b5a0 | `src/db/repo.ts:142-152` | błąd | drobna | Sesja `random:` z pustym identyfikatorem kursu jest traktowana jak sesja z całej bazy, zamiast zwrócić błąd. Sesja modułu nie sprawdza rodzaju modułu, więc moduł inny niż `quiz` z opublikowanymi pytaniami otwiera się jako zwykły quiz. Stan po f3f614c: sesja `challenge:` z pustym identyfikatorem kursu daje pustą listę zamiast całej bazy (ta połowa jest naprawiona). `getLesson` nadal nie sprawdza rodzaju modułu (ta połowa jest otwarta). | code-review | otwarte |
| A-012 | 8c36242 → a67b5a0 | `src/db/images.ts:8-22,39-42` | wydajność | drobna | Obraz jest zamieniany na `data:` URI przez składanie małych ciągów po 3 bajty, a w pamięci podręcznej mieści się do 80 takich wartości. Dla dużych obrazów (kilka MB) blokuje to wątek JS i zużywa dużo pamięci. Ograniczenie jest opisane w `DB_CONTENT_PLAN.md` (§1.4) jako znane; przy małych obrazach testowych nie występuje. | code-review | otwarte |
| A-013 | 8c36242 → a67b5a0 | `src/db/images.ts:53-57` | błąd | drobna | Błąd odczytu obrazu jest połykany bez zapisu w logu, a brakujący wiersz też zwraca `null`. Użytkownik widzi „Brak grafiki”, a przyczyna (uszkodzona baza albo brak identyfikatora) nie zostawia śladu. | code-review | otwarte |
| A-014 | 8c36242 → a67b5a0 | `src/components/DbImage.tsx:41-43` | błąd | drobna | Obraz ma `accessible` zawsze włączone, a `accessibilityLabel` bywa pusty. Czytnik ekranu zatrzymuje się na obrazie bez opisu. | code-review | otwarte |
| A-015 | 8c36242 → a67b5a0 | `src/app/practice.tsx:13; src/lib/progress.ts:39` | zbędny kod | drobna | Wartość nagrody (+10 XP) jest wpisana osobno w tekście ekranu i w regule naliczania. Zmiana reguły w jednym miejscu rozjedzie opis z zachowaniem. | odczyt | otwarte |
| A-016 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:87-132` | zbędny kod | drobna | W ŹRÓDŁO loader dopasowywał nazwy plików ikon po znormalizowanej nazwie (`norm`, `index_dir`) i pomijał wskazany kurs (`EXCLUDE_COURSES`). Oba mechanizmy służyły tylko źródłom ŹRÓDŁO, a późniejsze commity ŹRÓDŁO nie budują na nich poza pominiętym loaderem. W BAZA loader używa bezpośrednich ścieżek z `seed.json`, a brakujący plik zgłasza `add_image`. | odczyt | uproszczone w BAZA |
| A-017 | 8c36242 → a67b5a0 | `.gitattributes; .gitignore; metro.config.js:8-10; tsconfig.json:5` | zbędny kod | drobna | Konfiguracja ŹRÓDŁO odwoływała się do katalogów, których BAZA nie zawiera (stary szablon KMP, surowe źródła, dowiązanie dla starego modelu IDE) i do formatu treści w `.gitattributes`. Odniesienia usunięto, zachowanie budowania się nie zmienia. | odczyt | uproszczone w BAZA |

### Odstępstwa od 1:1

- Katalog `legacy_kmp/` z `8c36242` (stary szablon KMP/Compose, poza buildem) nie jest przenoszony. Nie ma go w §6 ani w §10; przyjęto pominięcie i do potwierdzenia przez właściciela.
- Ikony launchera i splash są plikami PNG zamiast WebP. Generator używa wyłącznie biblioteki standardowej Pythona, która nie koduje WebP. Wskazania w `res/mipmap-anydpi-v26` nie zależą od rozszerzenia.
- Kolejność commitów: dane testowe (`3df7502`) przed kodem (`a67b5a0`), jak w ŹRÓDŁO. Commit `dane(test)` zawiera też pliki wygenerowane (`content.db`, `contentVersion.ts`, `plansze.ts`), bo bez nich kod z `a67b5a0` nie przechodzi `tsc` (sprawdzone: 4 błędy bez nich, 0 z nimi).
- Wersja `0.0.1` w `package.json`, `app.json` i `versionName` w `app/build.gradle` (ŹRÓDŁO: `1.0.0` i `0.1.0`), zgodnie z §4.
- Nazwa repo i aplikacji (`przestaw-quizapp`, wyświetlana „Przestaw QuizApp”) pochodzi z polecenia sesji, a pakiet Androida `przestaw.learn.base` z §0.
- Opis kamienia v0.0.1 w §6 wymienia wybór akcentu i przełącznik PL/EN, ale commit `8c36242` ich nie zawiera (`settings.tsx` ma tylko reset postępów). Opis pochodzi z wpisu ŹRÓDŁO obejmującego v0.0.1–v0.1.0.
- Opis kamienia v0.0.1 w §6 mówi o 35 planszach, a `src/data/plansze.ts` w `8c36242` listuje 17. Dane i tak są pomijane.

## Kamień v0.1.0 — ustawienia i teoria w bazie

### Przeglądy

| Commit ŹRÓDŁO | Commit BAZA | Przegląd | Wynik |
|---|---|---|---|
| 4fba3d1 | ad9a968 | ponytail:ponytail-review | Brak uwag własnych. Dane testowe teorii i baza (schemat 2) sprawdzone: `PRAGMA foreign_key_check` pusty, 6 rozdziałów i kart, 5 plansz, `--strict` bez ostrzeżeń. |
| f3f614c | 19ed84b | ponytail:ponytail-review | Brak uwag do przepisania (`tsc` bez błędów). Uwagi do kodu odziedziczonego: A-018 do A-024; stan A-002 zmieniony (patrz tabela). |
| 7de0a75 | — | — | Pominięty: dane treści (słownik terminów wyciągnięty z oryginału). Żaden kod BAZA go nie używa. |
| 9832b87 | 1138abc | ponytail:ponytail-review | Brak uwag do przepisania (`tsc` bez błędów). Uwagi do kodu odziedziczonego: A-025, A-026. |
| e21fd07 | f494784 | ponytail:ponytail-review | Dokumentacja. Brak uwag. |
| 413f041 | d37c4b9 | ponytail:ponytail-review | Brak uwag do przepisania (`tsc` bez błędów). Uwagi do kodu odziedziczonego: A-027, A-028. |
| 9bde455 | fdca5c6 | ponytail:ponytail-review | Dokumentacja przepisana neutralnie. Uwagi do dokumentów odziedziczonych: A-030, A-032. |
| — | 7ccd17f | ponytail:ponytail-review | Wersja 0.1.0 w `package.json`, `package-lock.json`, `app.json`, `versionName` i opisie stanu. Brak uwag. |
| kamień | 530951e..7ccd17f | code-review (medium) | 10 uwag: 1 odrzucona, 2 dublują wcześniejsze (A-019, A-021), 4 nowe uwagi do ŹRÓDŁO (A-029, A-031, A-032, A-033), 3 dotyczą własnych dokumentów BAZA i są poprawione w commicie dokumentów (nieaktualne `MIGRACJA.md` i `DB_CONTENT_PLAN.md`, brak wpisu w `CHANGELOG.md`). Odrzucona: podwójne dotknięcie przy `instantAnswer` zapisuje odpowiedź dwa razy. Zakładała nieaktualną wartość `checked`, a zdarzenia dotknięcia są obsługiwane po kolei z odświeżeniem między nimi; nie sprawdzono na urządzeniu (niezweryfikowane). Skill uruchomił się w katalogu ŹRÓDŁO, więc zakres i ścieżkę BAZA podano w poleceniu. |

### Uwagi

| ID | Commit ŹRÓDŁO → BAZA | Miejsce | Kategoria | Waga | Opis | Źródło | Status |
|---|---|---|---|---|---|---|---|
| A-018 | f3f614c → 19ed84b | `src/lib/settings.ts:54-57,61` | błąd | drobna | Błąd odczytu ustawień jest połykany (`.catch(() => {})`), a niepoprawny zapis w pamięci trwałej cicho wraca do wartości domyślnych (`sanitize`). Błąd zapisu ustawień też jest ignorowany. Użytkownik traci wybór języka, rozmiarów i zapisanych kursów bez komunikatu. Ta sama klasa błędu co A-001. | odczyt | otwarte |
| A-019 | f3f614c → 19ed84b | `src/lib/settings.ts:43; src/db/repo.ts:155-166` | błąd | drobna | Lista zapisanych kursów nie jest sprawdzana względem bazy treści. Po aktualizacji treści, która usuwa kurs, identyfikator zostaje w `enrolled`; gdy to jedyny zapisany kurs, przycisk wyzwania jest aktywny, a sesja kończy się komunikatem „Brak pytań”. Start dodatkowo cicho pomija taki kurs na liście „Moje kursy”, a `canChallenge` zostaje włączone (code-review). | odczyt; code-review | otwarte |
| A-020 | f3f614c → 19ed84b | `src/lib/progress.ts:22-29,67-69` | błąd | ważna | `load()` ustawia znacznik `loaded` przed odczytem, więc drugie wywołanie (`loadProgress`, `useProgress`) wraca od razu, choć odczyt pierwszego jeszcze trwa. Quiz otwarty jako pierwszy ekran czeka na odczyt (to naprawia A-002), ale gdy odczyt zaczął już inny ekran, `getProgress().answered` może być jeszcze puste, a pierwsza odpowiedź nadpisze zapisane postępy. | odczyt | otwarte |
| A-021 | f3f614c → 19ed84b | `src/app/settings.tsx:58` | błąd | drobna | Wersja aplikacji w ustawieniach ma wpisaną na stałe wartość zastępczą (`Constants.expoConfig?.version ?? '0.1.0'`). Gdy konfiguracja nie zawiera wersji, ekran pokazuje nieprawdziwą wersję zamiast błędu. | odczyt; code-review | otwarte |
| A-022 | f3f614c → 19ed84b | `src/i18n/index.ts:11; src/app/settings.tsx:35` | zbędny kod | drobna | `translate` zwraca tekst polski albo sam klucz, gdy brakuje wpisu w słowniku. Typ `Record<Key, string>` wymusza kompletność słownika w czasie kompilacji, więc ta gałąź nie działa dla kluczy typowanych. Rzutowanie `as Key` przy kolorach (`accent.${id}`) omija sprawdzenie: nowy kolor bez wpisu pokaże klucz zamiast nazwy. | odczyt | otwarte |
| A-023 | f3f614c → 19ed84b | `src/db/repo.ts:142-166; src/lib/settings.ts:37-45` | brak testu | drobna | Dobór pytań do lekcji (najpierw nieopanowane, ucięcie do rozmiaru, moduł z mniejszą liczbą pytań), `getChallenge` i `sanitize` ustawień nie mają testu. Zmiana kolejności lub ucięcia nie zostawia sygnału. Rozszerza A-008. | odczyt | otwarte |
| A-024 | f3f614c → 19ed84b | `src/i18n/pl.ts:56; src/i18n/en.ts:53` | dokumentacja | drobna | Tekst widoczny dla użytkownika („Wkrótce”) odsyła do pliku z repozytorium (`GAMIFICATION_DESIGN.md`), którego użytkownik aplikacji nie ma. | odczyt | otwarte |
| A-025 | 9832b87 → 1138abc | `src/app/settings.tsx:39-44` | błąd | drobna | Przełącznik „Odpowiedź po dotknięciu” (`Switch`) nie ma `accessibilityLabel`. Czytnik ekranu odczytuje sam przełącznik bez nazwy, a opis leży obok w osobnym elemencie tekstowym. | odczyt | otwarte |
| A-026 | 7fdd472 → 32c1f40 | `src/db/repo.ts:81` | zbędny kod | drobna | `getTotals` nie ma już żadnego wywołania (Start liczy pytania przez `getQuestionIdsByCourse`). Funkcja i jej obsługa pustej listy kursów („wszystkie”) to martwy kod. | odczyt (grep w `src`) | otwarte |
| A-027 | 413f041 → d37c4b9 | `src/lib/progress.ts:30-33,76-79` | błąd | drobna | Passa w dniach liczy dzień z lokalnej daty urządzenia. Gdy ostatnia nauka ma datę z przyszłości (zegar cofnięty albo zmiana strefy na zachód), nie jest ona ani dzisiejsza, ani wczorajsza: wyświetlana passa spada do 0, a pierwsza odpowiedź zaczyna nową passę od 1, bez komunikatu. | odczyt | otwarte |
| A-028 | 413f041 → d37c4b9 | `src/lib/progress.ts:17-48,76-79` | brak testu | ważna | Logika dat passy (`dayKey`, `currentStreakDays`, przejście przez północ, miesiąc i rok) oraz migracja starego zapisu (`migrate`) nie mają testu. Są to czyste funkcje, łatwe do sprawdzenia, a błąd zeruje passę albo postępy użytkownika bez sygnału. W ŹRÓDŁO opisano jedynie ręczne sprawdzenie na urządzeniu. | odczyt | otwarte |
| A-029 | 7fdd472 → 32c1f40 | `src/app/index.tsx:22; src/db/repo.ts:16-19,69-74` | błąd | drobna | Liczniki postępu na Starcie liczą pytania tylko z modułów rodzaju `quiz` (`getQuestionIdsByCourse`), a lista kursów (`getCourses`) i ekran kursu (`getQuestionIdsByModule`) liczą pytania ze wszystkich rodzajów modułów. Ten sam kurs pokazuje różne sumy; przy kursie z modułem innego rodzaju użytkownik jest na 100% na Starcie, a ekran kursu pokazuje niedokończone moduły. | code-review | otwarte |
| A-030 | 9bde455 → fdca5c6 | `GAMIFICATION_DESIGN.md §10.1, §10.6` | dokumentacja | drobna | Karta dnia uznaje passę za zagrożoną od godziny 18:00, a przypomnienie o passie jest planowane na 18:30. Progi nie są spójne: między 18:00 a 18:30 karta ostrzega, a przypomnienia jeszcze nie ma. | odczyt | otwarte |
| A-031 | f3f614c → 19ed84b | `src/app/theory.tsx:53-58` | błąd | drobna | Ekran teorii wyświetla dwa poziomy: rozdział i karty. `renderChapter` nie schodzi do `children` kart, a schemat (`parent_id`) i `getTheory()` dopuszczają dowolną głębokość. Rozdziały i plansze na trzecim poziomie zostałyby załadowane przez seed bez ostrzeżenia i nigdy by się nie pojawiły. | code-review | otwarte |
| A-032 | 9bde455 → fdca5c6 | `PROJECT_DESIGN.md:119` | dokumentacja | drobna | Dokument projektowy opisuje zapis `progress.v1` jako `{ xp, streak, bestStreak, answered }`, a kod zapisuje `{ xp, run, bestRun, streakDays, lastActiveDate, answered }` (stare nazwy występują tylko w `migrate`). W ŹRÓDŁO ta sama niezgodność jest w `PROJECT_DESIGN.md`; sekcja 1.3 tego samego pliku mówi już o `bestRun`. | code-review | otwarte |
| A-033 | f3f614c → 19ed84b | `src/db/repo.ts:12-25,185-195` | architektura | drobna | `getTheory()` nie filtruje po `theory_chapters.lang`, choć schemat przechowuje język rozdziału, a interfejs ma przełącznik PL/EN. Przy drugim banku teorii w innym języku użytkownik zobaczy oba zestawy w jednej liście. | code-review | otwarte |

### Odstępstwa od 1:1

- Commit `7de0a75` (słownik terminów wyciągnięty z oryginału, dane treści) jest pominięty. Kod BAZA go nie używa, więc nie powstał `dane(test)`.
- Skrypt `scripts/extract_glossary_en.py` z `9832b87` (wyciąga dane z oryginału) nie jest przenoszony.
- Dokument `GAMIFICATION_DESIGN.md` jest przepisany neutralnie: bez odwołań do oryginału, bez nazw maskotki, rang i morskich cytatów, z neutralnymi rangami (Nowicjusz do Legenda), nazwami póz i przykładowymi parametrami egzaminu. Liczby (XP, poziomy, odstępy, wagi) bez zmian.
- Dane testowe teorii (`content/test/theory.json`, 3 rozdziały, 3 karty, 5 plansz) mają kształt danych ŹRÓDŁO, ale nie jego treść. Plansze testowe z v0.0.1 (`content/test/plansze`) zostały usunięte razem ze skryptem `build_data.py`, jak w ŹRÓDŁO.
- Commit `chore: wersja 0.1.0` nie ma odpowiednika w ŹRÓDŁO (tam wersje `1.0.0` i `0.1.0` były niespójne); data równa dacie ostatniego commita ŹRÓDŁO kamienia.
- Opis commita BAZA 32c1f40 zawiera linię „Zmiana zachowania: …”. To nie jest trailer (spacja w kluczu), ale wygląda jak linia „Klucz: wartość”. Nie przepisywano jej, bo zmiana hasha wymaga zgody na przepisanie historii; w kolejnych commitach zmiany zachowania opisano zdaniami bez dwukropka.

## Audyt końcowy

Powstaje w fazie F7 (`ponytail:ponytail-audit` na stanie końcowym BAZA).
