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

## Widżety na kartach teorii

`theory_figures.body` zawiera listę bloków JSON. Blok z polami `widget` i `params` działa w czytniku
oraz w widoku otwieranym z pytania. [Typy i walidacja](src/db/widgets.ts) nie wymagają zmiany schematu bazy.

Jeśli rozdziały główne mają różne wartości `theory_chapters.lang`, lista teorii pozwala wybrać język.
Domyślnie pokazuje język interfejsu, a gdy go brakuje — pierwszy dostępny. Odsyłacz z pytania
otwiera przypisaną kartę niezależnie od filtra listy.

Na głównym poziomie karty `choice: {name, options: [{label, title?, ruleRef?}], scrollToTop?}`
tworzy przełącznik. `when: {"tryb": 1}` pokazuje blok po wyborze drugiej opcji przełącznika `tryb`.
Domyślna jest pierwsza opcja (indeks 0). Wszystkie warunki muszą być spełnione. Wspólna nazwa
zachowuje wybór między kartami w tym samym czytniku. Kolejność opcji musi być na nich taka sama.
`initial` zmienia indeks startowy, a `byQuestion` mapuje identyfikator pytania na indeks przy wejściu
z powiązanego pytania. Ręczny wybór ma pierwszeństwo przed oboma ustawieniami.
Opcjonalne `matrix: {axis, corner, swap, legend, examples}` wyświetla pierwsze N² opcji w tabeli
według wierszy, gdzie `axis` to N wspólnych nagłówków. `cell` to skrót w komórce, `color` to
opcjonalne tło `#RRGGBB`, `label` podaje pełny opis. Dalsze opcje to przykłady poza tabelą.

Poza `bar-chart`, `sector-diagram` i `sound-list` czytnik obsługuje:

- `flow-steps` — kolejne kroki z etykietą i opcjonalnym objaśnieniem.
- `light-rhythm` — wspólną oś czasu `span_s`, okresy `period_s` i odcinki `on` w sekundach.
  Każdy odcinek ma początek, czas trwania i opcjonalny kolor. Pauza i zmiana tempa nie zerują czasu.
  Przesunięcie suwaka zatrzymuje tylko dany widżet w wybranej chwili.
  Przy ograniczeniu ruchu animację uruchamia się ręcznie. Ilustracja główna pozostaje widoczna.
- `vector-scene` — pojedynczą planszę SVG lub zestaw `panels` z legendą. Na wąskim ekranie panele są jeden pod drugim.
  Panel może zawierać tło `background` oraz `sprites` z polami `imageId` i `rect` (x, y, szerokość, wysokość).
  Obrót `angle` jest liczony w stopniach względem środka obiektu. `outline` to opcjonalna ścieżka obrysu przed obrotem,
  a `opacity` określa krycie obrazu. Dotknięcie panelu otwiera powiększenie.
- `layer-scene` — dwa widoki (`day`, `night`) z osobnymi rastrami, figurami i punktami świetlnymi.
  `start` wybiera pierwszy widok lub losuje go (`random`). Identyfikatory obrazów muszą wskazywać
  odpowiednie rekordy `images` w docelowej bazie. Scena czeka na komplet obrazów wybranego widoku.

W `sound-list` wiersz może mieć `spans` — pary sekund `[początek, koniec]` dla kolejnych symboli `pattern`.
Odtwarzacz podświetla bieżący odcinek według pozycji nagrania. Bez `spans` pozostaje dotychczasowy zapis rytmu.

Nieznany typ lub odrzucone parametry powodują wyświetlenie komunikatu przy bloku. Taki blok nie zastępuje
ilustracji głównej. Widżety kart nie zmieniają sposobu wyświetlania pytań i egzaminów.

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

## Import Anki w QuizApp na Androidzie

**Kursy → Importuj talię Anki (.apkg)**. Wybierz plik, a po zapisie otwórz kurs. Do powtórek zapisz się na kurs.
Pakiet tworzy jeden kurs i moduł. Język kursu odpowiada językowi interfejsu przy imporcie. Pytania trafiają do
osobnej bazy `anki.db`, dostępnej razem z treścią wbudowaną przez tymczasowe widoki SQLite.
Aktualizacja bazy demo nie usuwa talii. Ponowny import tego samego zestawu kart (GUID notatki i numer karty)
nie zastępuje treści ani postępów. Klienci bez modułu Android `AnkiImport` nie pokazują przycisku.

Obsługiwane są standardowe dwupolowe karty Basic, odwrócone i proste Cloze z jedną luką na numer.
Przy imporcie tekstowych kart „QuizApp Basic” odpowiedzi wielokrotnego wyboru i wyjaśnienie pozostają osobno.
Plik Anki nie zawiera pierwotnych błędnych wariantów, więc nie da się odtworzyć ich dokładnie.
QuizApp wyświetla tekst bez stylów HTML i najwyżej jeden obraz na przodzie. Alternatywne odpowiedzi pochodzą
z pozostałych kart. Jeśli nie można dobrać innej odpowiedzi, brakuje grafiki, karta jest pusta albo wymaga
nieobsługiwanego szablonu lub dźwięku, aplikacja odrzuca całą talię. Nie importuje historii powtórek Anki.
Limity: 10 000 kart, 128 MiB na archiwum i rozpakowaną bazę, 4 MiB na obraz, 12 MiB na obrazy łącznie.

### Testy importu

[Czytnik referencyjny](scripts/anki/reference.py) używa oficjalnej biblioteki Anki do odczytu syntetycznych paczek.
Test uruchamia właściwy zapis QuizApp, lekcję, ocenę, XP, powtórki, wyzwanie i egzamin z tymczasową bazą.
Nie zastępuje sprawdzenia czytnika Kotlin na Androidzie.

Uruchomienie po `npm ci` (sprawdzone na Node 26 i Pythonie 3.13, PowerShell):

```powershell
py -3 -m venv .venv-anki
$env:ANKI_PYTHON = (Resolve-Path .venv-anki\Scripts\python.exe).Path
& $env:ANKI_PYTHON -m pip install anki==26.11 zstandard==0.26.0
npm run check:anki-import
npm run check:anki-import -- v3
```

Można wybrać `v1`, `v2` albo `v3`. Bez argumentu test obejmuje wszystkie wersje.
Do ręcznego sprawdzenia użyj `& $env:ANKI_PYTHON scripts\anki\cases.py dist\anki-cases` (pusty lub nowy katalog).
Zależności są wyłącznie testowe, poza standardowym `npm run check`.

Test przez interfejs Androida (osobny emulator z zainstalowanym QuizApp, polski interfejs, wyłączone
natychmiastowe sprawdzanie, `adb` w PATH lub w `ADB`):

```powershell
& $env:ANKI_PYTHON -B scripts\anki\android.py emulator-5556 dist\anki-e2e
```

Test dodaje cztery syntetyczne kursy i wyniki dwóch lekcji na emulatorze. Nie czyści danych aplikacji.
Sprawdza własny eksport QuizApp, trzy generacje APKG, odmowy, ponowny import i restart procesu.
Zrzuty i stan interfejsu trafiają do wskazanego katalogu.

- **v1**: `collection.anki2`, schemat 11, bez `meta`. Wariant odtworzony z kolekcji legacy, nie eksport historycznej aplikacji.
- **v2**: `collection.anki21`, schemat 11, także bez `meta`. **v3**: `collection.anki21b`, schemat 18, Zstandard i mapa mediów Protobuf.
  V2 i v3 eksportuje Anki 26.11. W obu trzeba pominąć zastępczą `collection.anki2`.
- **Przyjąć:** trzy warianty podstawowe oraz `gaps`, `stale`, `no-meta`, `extra`. Luki w numeracji mediów, nieaktualne pola pomocnicze
  i dodatkowe metadane nie mogą zmieniać treści. Z 4 notatek mają powstać **6 pytań**: Basic z obrazem, dwa kierunki,
  dwie luki Cloze i zwykła karta.
- **Odrzucić w całości:** pozostałe paczki, m.in. brak odpowiedzi, osierocona karta, notatka bez karty,
  brak potrzebnej grafiki, uszkodzona właściwa kolekcja i nieznany format. Dodatkowo test wymusza błąd SQLite
  przy szóstym pytaniu w każdej wersji. Po ponownym otwarciu baza ma być identyczna jak przed próbą.

Źródła formatu: [wersje paczek Anki](https://github.com/ankitects/anki/blob/5d146376eb13b7b1f087d6b8c0ce3ce6a3b7c64d/rslib/src/import_export/package/meta.rs),
[metadane i media](https://github.com/ankitects/anki/blob/5d146376eb13b7b1f087d6b8c0ce3ce6a3b7c64d/proto/anki/import_export.proto).
[Zasoby testowe AnkiDroid](https://github.com/ankidroid/Anki-Android/tree/main/AnkiDroid/src/test/resources)
obejmują też samodzielne bazy `.anki2`; nie są one tym samym co pakiety `.apkg`.

## TODO: ankiety

- Przenieść kreator ankiet z KotnikSurvey do QuizApp, zachowując obsługę bieżących definicji.
- Dodać eksport ankiet do Anki po podglądzie i jawnym wyborze pól. Nie dołączać skanów ani uwag OCR.

## Motyw Przestaw

Wzorzec CSS i makiety są w submodule `theme/zensical_przestaw`. Aplikacja korzysta z natywnych stylów `src/theme/`, bez przeglądarki i generatora CSS. `npm run check:logic` sprawdza zgodność z paletą i promieniami CSS oraz kontrast siedmiu akcentów.

W teorii `reading` w `src/theme/theme.ts` odwzorowuje `przestaw-reading.css` (1 rem = 20 dp). Limit 75 ch dotyczy tekstu i list, nie plansz. Akcent z ustawień wyróżnia m.in. numerację, ramki i postęp odsłuchu. Kolory świateł i oznaczeń na ilustracjach wynikają z treści karty.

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
