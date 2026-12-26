# Przestaw QuizApp — aplikacja Android (React Native / Expo)

Projekt otwierasz w Android Studio z **korzenia** `przestaw-quizapp`. Moduł Gradle `:app` (katalog `app/`)
to natywna powłoka RN, więc przycisk Run uruchamia aplikację bezpośrednio (np. na „Medium Phone API 37").
Do działania wymagane są `node` i `npm`; JDK 17+ jako Gradle JDK.

```bash
git submodule update --init theme/zensical_przestaw
npm ci --legacy-peer-deps
npm run check
```
Bundle JS jest wbudowywany także w debugu (`debuggableVariants = []` w `app/build.gradle`),
więc Run działa bez Metro. Do szybkiej pracy z hot reload usuń tę linię i uruchom `npm start`.

## Struktura
- `app/`, `build.gradle`, `settings.gradle`, `gradle/` — natywny projekt Android (moduł `:app`).
- `src/app/` — ekrany (expo-router, **prawy drawer**): Start, Kursy, Wyzwania, Teoria, Eksport, Ustawienia, `quiz/[id]`.
- `src/learning/` — sesje nauki, powtórki, egzaminy i statystyki. `src/user/` zapisuje postępy i ustawienia w `user.db`. Nieznana wersja schematu zatrzymuje start bez usuwania danych. Demo nie importuje zapisów AsyncStorage z 0.1.0.
- `db/demo.json` — neutralne kursy PL i EN. `npm run db:seed` odtwarza wyłącznie demo i jego wersję na schemacie z `db/schema_content.sql` (Python 3.11+ z `sqlite3.serialize`). Do uruchomienia gotowej aplikacji nie trzeba generować bazy.
- `npm run check` wymaga Node z `node:sqlite` i Pythona 3. Sprawdza m.in. logikę nauki oraz zapytania do bazy testowej i demo.

## Eksport i zapis egzaminów

- Ustawienie „Zapisuj przebieg egzaminów” (`saveExams`, domyślnie wyłączone). Wyłączone: egzamin zapisuje wynik, XP, poprawność odpowiedzi na każde pytanie i powtórki,
  a w `answer_log` ma `chosen_options = '[]'`. Włączone: w tej samej transakcji powstaje wiersz `exam_records`
  z czasem rozpoczęcia i końca, wersją treści, kursem, kolejnością pytań i pokazanych opcji, wyborem, poprawnymi i pominiętymi.
- Ekran „Eksport” w menu (`src/app/export.tsx`): pytania kursu do Anki `.apkg` (wszystkie, z błędami albo pominięte
  w zapisanych egzaminach, z grafikami), zapisane egzaminy (JSONL, CSV), wyniki ankiet (CSV z opisem kolumn, JSONL)
  i definicje ankiet (JSON `przestaw-survey`). Pozycje nauki są widoczne przy włączonej nauce, ankiet przy włączonych ankietach.
  Plik trafia do katalogu wybranego w systemowym oknie; anulowanie niczego nie zapisuje. Sesje ankiet bez odpowiedzi
  w widocznym punktowanym pytaniu nie są eksportowane, a ekran podaje je z powodem.
- „Tylko z błędami” oznacza co najmniej jeden błędny wybór. Samo pominięcie nadal obniża wynik egzaminu, ale nie dodaje pytania do tej talii.
  Przy aktualizacji do `user.db` v4 aplikacja uwzględnia starsze błędy tylko wtedy, gdy zapisano wybrane opcje.
- Domyślna nazwa eksportu to `RRRR-MM-DD-tytul.ext`. Gdy nazwa jest zajęta, aplikacja dodaje numer przed rozszerzeniem.
  W aplikacjach z ekranem Eksport moduł Android `ExportNamesPackage` odczytuje nazwy z wybranego folderu i po zapisie z dokumentu, także gdy URI nie zawiera nazwy.
- `src/export/zip.ts` i `anki.ts` nie zależą od Expo (ZIP STORED z CRC-32, kolekcja Anki w schemacie 11);
  `npm run check:export` rozpakowuje wynik własnym parserem i sprawdza kolekcję w `node:sqlite`.

## TODO: ankiety

- Przenieść kreator ankiet z KotnikSurvey do QuizApp, zachowując obsługę bieżących definicji.
- Dodać eksport ankiet do Anki po podglądzie i jawnym wyborze pól. Nie dołączać skanów ani uwag OCR.

## Motyw Przestaw

Wzorzec CSS i makiety są w submodule `theme/zensical_przestaw`. Aplikacja korzysta z natywnych stylów `src/theme/`, bez przeglądarki i generatora CSS. `npm run check:logic` sprawdza zgodność z paletą i promieniami CSS oraz kontrast siedmiu akcentów.

## Jako submoduł

Klient buduje własny projekt Android. Klient nauki w konfiguracji Expo Router wskazuje `quizapp/src/app`.
W `tsconfig.json` ustawia te same aliasy co demo, ale względem katalogu klienta:
`@quiz/theme`, `@quiz/contentVersion`, `@quiz/appConfig` i `@quiz/assets/*`. Domyślne `src/config/appConfig.ts`
włącza naukę bez ankiet. Wspólne trasy wymagają `@react-native-community/datetimepicker` 9.1.0 także przy ukrytej zakładce ankiet.
Metro korzysta z zależności klienta,
bez drugiej kopii Reacta z `quizapp/node_modules`. Dane klienta nie trafiają do tego repozytorium.

Klient ankiet może używać własnych tras. `src/surveys/collection.ts` obsługuje formaty, szkice i zatwierdzanie,
`definition.ts` przekształca polski format JSON, a `export.ts` generuje pliki pojedynczych lub wielu ankiet.
Formularz `src/components/SurveyForm.tsx` jest wspólny: pola, `showIf`, spis części z postępem, autozapis, wznowienie
ostatniej części i zatwierdzanie. Tryb `autosave` (trasa `survey/[id]`) zatwierdza każdą zmianę, tryb `drafts` zapisuje
szkic i ma przycisk „Zatwierdź odpowiedzi”. Klient dokłada własne elementy przez wstawki (`header`, `itemExtra`,
`sectionExtra`, `listHeader`, `listFooter`, `pageExtra`), np. wycinki skanu i uwagi OCR.
Klient odpowiada za wybór pliku, OCR i zapis lub udostępnienie eksportu.
