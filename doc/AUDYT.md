# AUDYT — przepisanie aplikacji commit po commicie

Audyt zbiera uwagi z przeglądu każdego przepisanego commita (`ponytail:ponytail-review`), z przeglądu każdego kamienia (`code-review`, poziom `medium`),
z własnego odczytu przy przepisywaniu oraz (na końcu pracy) z `ponytail:ponytail-audit`. Opisy są neutralne: bez treści i bez danych osobowych.
Uwagi do kodu odziedziczonego po ŹRÓDŁO nie są naprawiane w BAZA (historia zostaje 1:1); naprawa następuje tam, gdzie naprawił ją ŹRÓDŁO.

## Podsumowanie

Uwag razem: **17**.

| Status | Liczba |
|---|---|
| otwarte | 15 |
| naprawione w ŹRÓDŁO | 0 |
| uproszczone w BAZA | 2 |
| naprawione w BAZA (decyzja właściciela) | 0 |

| Kategoria | Liczba | w tym otwarte |
|---|---|---|
| błąd | 10 | 10 |
| bezpieczeństwo | 2 | 2 |
| brak testu | 1 | 1 |
| wydajność | 1 | 1 |
| zbędny kod | 3 | 1 |

| Waga | Liczba | w tym otwarte |
|---|---|---|
| krytyczna | 0 | 0 |
| ważna | 5 | 5 |
| drobna | 12 | 10 |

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
| A-002 | 8c36242 → a67b5a0 | `src/lib/progress.ts:22-46` | błąd | ważna | `load()` ustawia znacznik `loaded` przed odczytem, a `recordAnswer` i `resetProgress` nie czekają na koniec odczytu. Ekran quizu nie używa `useProgress`, więc gdy quiz otwiera się jako pierwszy ekran (np. przez link ze schematem aplikacji), pierwsza odpowiedź zapisuje pusty stan z jedną odpowiedzią i nadpisuje zapisane postępy. | code-review; odczyt | otwarte |
| A-003 | 8c36242 → a67b5a0 | `src/app/index.tsx:13-14,30` | błąd | drobna | Licznik „Opanowane” liczy poprawne odpowiedzi z zapisanych postępów, także dla pytań, których po zmianie treści już nie ma, a mianownik liczy bieżące pytania opublikowane. Po aktualizacji treści tekst może pokazać więcej niż suma (np. 30 / 25). Pasek jest ucinany do 100%, tekst nie. | odczyt | otwarte |
| A-004 | 8c36242 → a67b5a0 | `src/db/content.ts:23-26` | błąd | ważna | Podmiana bazy treści (`forceOverwrite`) nie usuwa plików `-wal` i `-shm` poprzedniej bazy i nie obsługuje uszkodzonej bazy, więc po aktualizacji aplikacja może nie otworzyć bazy treści. To hipoteza, niezweryfikowana na urządzeniu; ŹRÓDŁO opisuje naprawę tego obszaru w jednej z kolejnych wersji. | odczyt | otwarte |
| A-005 | 8c36242 → a67b5a0 | `app/build.gradle:113,118` | bezpieczeństwo | ważna | Wydanie (`release`) jest podpisywane kluczem debugowym z repozytorium (`app/debug.keystore`, hasło publiczne). Każdy może podpisać zmodyfikowany pakiet tym samym kluczem. Klucz jest standardowym kluczem szablonu Androida, bez danych osobowych, więc nie ma wycieku, ale taki pakiet nie nadaje się do dystrybucji. | odczyt; code-review | otwarte |
| A-006 | 8c36242 → a67b5a0 | `app/src/main/AndroidManifest.xml:3-6,14` | bezpieczeństwo | drobna | Manifest deklaruje uprawnienia, których kod w `src/` nie używa (`SYSTEM_ALERT_WINDOW`, `VIBRATE`, odczyt i zapis pamięci zewnętrznej), a `allowBackup="true"` włącza kopię zapasową skopiowanej bazy treści. Uprawnienia pochodzą z szablonu; `SYSTEM_ALERT_WINDOW` jest potrzebne tylko w wariantach debugowych. | odczyt; code-review | otwarte |
| A-007 | 8c36242 → a67b5a0 | `scripts/build_data.py:20` | błąd | drobna | Gdy katalog źródłowy plansz nie istnieje, `glob` zwraca pustą listę i skrypt cicho generuje pusty rejestr plansz (`plansze=0`) zamiast błędu. Ekran teorii pokazuje wtedy pustą listę bez żadnego komunikatu. | odczyt | otwarte |
| A-008 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:137-199; src/db/repo.ts:146` | brak testu | ważna | Nakładanie poprawek (`apply_corrections`, zapis historii zmian), walidacja pytań (`validate`) i ocena odpowiedzi (`isCorrect`) nie mają żadnego testu. Błąd w którymkolwiek z nich zmienia treść lub wynik quizu bez sygnału. W tym punkcie jedynym checkiem jest `tsc`. | odczyt | otwarte |
| A-009 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:225-270` | błąd | drobna | Seed zapisuje `content.db` i `contentVersion.ts` przed sprawdzeniem ostrzeżeń, a wynik `validate()` nie jest używany. Z `--strict` skrypt kończy się kodem 1, ale niepoprawna baza i nowa wersja treści są już w drzewie roboczym i można je zacommitować. Bez `--strict` błędy walidacji nie przerywają budowy. | code-review | otwarte |
| A-010 | 8c36242 → a67b5a0 | `scripts/seed_content_db.py:127` | błąd | drobna | Loader czyta `o["text"]` bez `get` i nie wstawia `answer_options.image_id` ani `explanation_images`, choć schemat, `repo.ts` i `OptionCard` obsługują odpowiedzi-obrazy i obrazy w uzasadnieniu. Opcja bez tekstu przerywa budowę błędem `KeyError`, a żadne dane nie mogą dotrzeć do tych ścieżek widoku. | code-review | otwarte |
| A-011 | 8c36242 → a67b5a0 | `src/db/repo.ts:128-134` | błąd | drobna | Sesja `random:` z pustym identyfikatorem kursu jest traktowana jak sesja z całej bazy, zamiast zwrócić błąd. Sesja modułu nie sprawdza rodzaju modułu, więc moduł inny niż `quiz` z opublikowanymi pytaniami otwiera się jako zwykły quiz. | code-review | otwarte |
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

## Audyt końcowy

Powstaje w fazie F7 (`ponytail:ponytail-audit` na stanie końcowym BAZA).
