# CHANGELOG — Przestaw QuizApp

Historia wydań, od najnowszego. Każdy wpis odpowiada kamieniowi przepisanej historii aplikacji i wskazuje, co pominięto. Uwagi z przeglądów: `doc/AUDYT.md`; mapowanie na commity ŹRÓDŁO: `doc/MIGRACJA.md`.

---

## v0.5.0 — wspólny formularz ankiet, podskale, eksport i zapis egzaminów

- Formularz ankiety (`src/components/SurveyForm.tsx`) jest wspólny dla QuizApp i KotnikSurvey. QuizApp zapisuje każdą zmianę, KotnikSurvey prowadzi szkic z jawnym zatwierdzeniem. Poprawione uwagi OCR (`review.fixed`) zostają w bazie po restarcie.
- Format ankiety w wersji 2: skala może podać listę podskal (`subscales`) i sposób wyniku łącznego (`total`: z pytań albo z podskal). Wersja 1 nadal działa.
- Eksport ankiet pomija egzemplarze bez odpowiedzi na widoczne pytanie punktowane i podaje powód. JSONL w wersji 2 odróżnia wynik zero od braku wyniku.
- Nowy ekran Eksport: pytania kursu do Anki (`.apkg`, z grafikami; wszystkie, z błędami albo pominięte), zapisane egzaminy (JSONL, CSV), wyniki i definicje ankiet.
- Opcja „Zapisuj przebieg egzaminów”, domyślnie wyłączona. Po włączeniu baza `user.db` (schemat 3, tabela `exam_records`) przechowuje czas, wersję treści, kolejność pytań i opcji oraz odpowiedzi wybrane, poprawne i pominięte. Po wyłączeniu egzamin nie zapisuje wybranych opcji.

---

## v0.4.0 (2026-12-26) — wspólny silnik nauki i ankiet

- Domyślna aplikacja służy do nauki. Klient ankiet korzysta z formularzy, kalendarza, importu definicji, walidacji, punktacji i eksportu CSV, JSON i JSONL.
- Moduł ankiet zapisuje szkice i zatwierdzone odpowiedzi w `surveys.db`. Odczyt skanów pozostaje po stronie klienta.
- Wersja zawiera poprawki lekcji z 0.3.1.

## v0.3.1 (2026-12-26) — poprawki lekcji

- Poprawna odpowiedź, której nie zaznaczono, ma zieloną obwódkę i opis „Poprawna, niezaznaczona”, bez wypełnienia i bez ✓. Czytnik ekranu nie nazywa jej już trafioną.
- Następne pytanie w lekcji zaczyna się od góry ekranu.
- Pytanie bez wyjaśnienia i ilustracji nie pokazuje pustej karty „WYJAŚNIENIE”.
- Przy odpowiedzi po dotknięciu „Pokaż odpowiedź” zajmuje całą szerokość stopki.

## v0.3.0 (2026-12-24) — motyw Przestaw

- Ciemne powierzchnie, nagłówki monospace, zróżnicowane narożniki i trzy warianty przycisków.
- Jeden wybrany akcent steruje wyróżnieniami, kolorem tekstu i wypełnieniem przycisków.

## v0.2.1 (2026-12-24) — stabilizacja

- Egzamin zapisuje odpowiedzi i wynik w jednej transakcji. Błąd zapisu pozwala ponowić operację bez podwójnego XP.
- Wyjście z quizu nie otwiera próby w tle. Widoczne błędy zapisu na kurs i wczytywania powtórek.
- React Native Screens 4.28.0 z poprawką awarii podczas startu na Androidzie.

## v0.2.0 (2026-12-23) — wspólny silnik i samodzielne demo

- Silnik działa jako submoduł lub samodzielna aplikacja z kursami matematyki PL i EN.
- Schemat 14, egzaminy, powtórki, XP, słownik, karty teorii i dźwięki. Postępy i ustawienia przechowuje SQLite.
- Przed wersją 1.0.0 nie gwarantujemy zgodności wstecznej. Demo nie importuje postępów z AsyncStorage.

## v0.1.0 (2026-10-12) — ustawienia, języki i teoria w bazie

- Ustawienia: język interfejsu (PL/EN), rozmiar lekcji (15/30/45/60) i wyzwania (5/10/15/20/30), kolor belek (7 do wyboru), odpowiedź po dotknięciu (domyślnie wyłączona).
- Zapis na kursy. Wyzwanie losuje pytania z zapisanych kursów, lekcja bierze najpierw pytania nieopanowane. Start pokazuje listę zapisanych kursów, a licznik opanowanych liczy tylko ich pytania.
- Passa w dniach nauki i rekord poprawnych odpowiedzi z rzędu; stary zapis postępów jest migrowany przy odczycie.
- Teoria w bazie (schemat 2): rozdziały, karty i plansze zamiast wygenerowanego rejestru; usunięty skrypt kopiujący plansze.
- Dokumentacja projektowa: stan obecny i plan, poziomy, powtórki, losowanie ważone, karta dnia, tryb egzaminu.
- Dane testowe teorii: 3 rozdziały, 3 karty, 5 plansz generowanych skryptem.
- Pominięto względem ŹRÓDŁO: słownik terminów i skrypt jego wyciągania (treść), bank pytań, plansze, branding.
- Audyt: `doc/AUDYT.md` (kamień v0.1.0).

---

## v0.0.1 (2026-10-12) — PoC React Native / Expo

- Szkielet React Native 0.86 / Expo SDK 57 osadzony w natywnym projekcie Gradle (`:app`).
- Baza treści `content.db` (schemat 1) generowana z danych testowych (2 kursy, 3 moduły, 5 pytań) oraz dwie plansze testowe.
- Prawy drawer nawigacyjny, ciemny motyw.
- Pominięto względem ŹRÓDŁO: bank pytań, plansze teorii, branding i dokumenty treści. Wpis ŹRÓDŁO obejmuje v0.0.1–v0.1.0; wybór koloru wiodącego i przełącznik języka dochodzą w v0.1.0.
- Audyt: `doc/AUDYT.md` (kamień v0.0.1).
