# GAMIFICATION_DESIGN — poziomy, powtórki, wyzwania

Propozycja do zatwierdzenia; wszystkie liczby są propozycją. W kodzie są już: ustawienia (język, rozmiar lekcji i wyzwania, kolor belek), zapis na kurs
(`enrolled`) i wyzwanie z zapisanych kursów. Reszta (poziomy, SRS, dzienne cele) czeka na `user.db`.

## 1. Pojęcia

| Pojęcie | Znaczenie |
|---|---|
| **Kurs** | zbiór modułów; użytkownik może się na niego **zapisać** (`enrolled`) |
| **Moduł** | grupa pytań w kursie; pytanie może należeć do kilku modułów (M:N) |
| **Lekcja** | sesja z jednego modułu, **15 / 30 / 45 / 60** pytań (ustawienie); moduł z mniejszą liczbą daje wszystkie |
| **Wyzwanie** | **5 / 10 / 15 / 20 / 30** losowych pytań z **zapisanych** kursów (ustawienie) |
| **Powtórka** | pytania, których termin powtórki minął (SRS), z zapisanych kursów |

## 2. Stan pytania jest jeden (M:N)

Wszystko opiera się na `question_id`, nie na parze (moduł, pytanie):

- `question_state(question_id PK, streak_correct, last_correct, seen_count, wrong_count, last_answered_at, interval_days, due_at, updated_at)` — **jeden wiersz na pytanie**.
- Błąd tego samego pytania w module A i w module B zapisuje się w `answer_log` dwa razy (z kontekstem modułu), ale **stan i karta powtórki są jedne**.
  SRS liczy odpowiedzi z jednego dnia raz (drugi błąd tego dnia nie przesuwa terminu w tył).
- Metryki modułu (postęp, najlepszy wynik, gotowość do egzaminu, liczba pytań do powtórki) liczone w locie: `module_questions ⨝ question_state`.
  Pytanie wspólne dla dwóch modułów zalicza się w obu naraz.

**„Opanowane":** stopień SRS $\ge$ 3 (`streak_correct >= 3`, czyli interwał $\ge$ 8 dni). Liczniki na Starcie i w „Moje kursy" biorą pod uwagę tylko pytania **zapisanych** kursów.

## 3. Poziomy i XP

- **XP za odpowiedź:** +15 za poprawną, +2 za błędną (15/15 poprawnych w lekcji = **+225 XP**). Premia za passę w wyzwaniu: +5 co 5 poprawnych z rzędu.
- **Poziom** `= floor(XP / 500) + 1`.
- **Rangi** (nazwy przez i18n, PL/EN):

| Poziom | Ranga |
|---|---|
| 1 | Nowicjusz |
| 5 | Uczeń |
| 10 | Praktyk |
| 15 | Znawca |
| 20 | Ekspert |
| 23 | Mistrz |
| 30 | Legenda |

Komunikat „Nowa ranga" pojawia się na ekranie wyniku po przekroczeniu progu.

## 4. Powtórki (SRS)

Drabinka stałych odstępów dniowych bez zbędnego `ease_factor` i bez przycisków Hard/Easy w UI:

```ts
const SRS_INTERVALS = [1, 3, 8, 20, 50]; // w dniach
```

- **Ocena jest w 100% automatyczna** na podstawie poprawności odpowiedzi (`isCorrect`):
  - **Poprawna:** `streak_correct += 1`, `interval_days = SRS_INTERVALS[Math.min(streak_correct - 1, SRS_INTERVALS.length - 1)]`, `due_at = dziś + interval_days`.
  - **Błędna:** `streak_correct = 0`, `interval_days = 1`, `due_at = jutro` (reset do 1 dnia).
- **Przyciski Hard/Easy nie występują w interfejsie** — użytkownik rozwiązuje normalne pytanie testowe, a aplikacja sama nalicza termin.
- Po odpowiedzi w quizie podsumowanie pokazuje: „Następna powtórka jutro” (dla 1 dnia) lub „Następna powtórka za N dni” (z `interval_days`).
- **Powtórka** (przycisk na Starcie z liczbą pytań) = pytania z `due_at <= dziś` z zapisanych kursów, najbardziej zaległe najpierw, do `challengeSize`.
- Plakietka z liczbą pytań do powtórki na module = liczba pytań modułu z `due_at <= dziś`.
- **Opanowane:** `streak_correct >= 3` (interwał $\ge$ 8 dni).

## 5. Wyzwanie — algorytm selekcji „random-nie-random”

Źródło: pytania `published`, moduły `quiz`, kursy z `enrolled`. Brak zapisanych kursów → przycisk wyłączony z podpowiedzią.
Zamiast czystego `ORDER BY RANDOM()` wyzwanie priorytetyzuje pytania dawno niewidziane oraz nowe, stosując **losowanie ważone bez powtórzeń (algorytm A-Res / Efraimidisa-Spirakisa)**.

### 5.1 System wag (czas od ostatniej odpowiedzi)

Waga $w$ jest liczona na podstawie różnicy czasu między chwilą obecną a `last_answered_at` z tabeli `question_state`:

| Czas od ostatniej odpowiedzi | Waga $w$ | Uzasadnienie |
|---|---|---|
| **Nigdy niewidziane** (`last_answered_at IS NULL`) | **500** | Maksymalny priorytet — poznawanie nowego materiału |
| **Odpowiedź dzisiaj** ($< 24\,\text{h}$) | **1** | Minimalna szansa (nie powtarzamy pytań widzianych przed chwilą) |
| **Odpowiedź $\ge 1$ dzień temu** | **$\min(50, \lfloor\text{dni}\rfloor) \times 10$** | Liniowy wzrost: 1 dzień temu = 10, 2 dni = 20, ..., $\ge 50$ dni = 500 |

Pytanie sprzed ponad miesiąca ($\ge 50$ dni) ma **50 razy większą szansę** na wylosowanie niż pytanie z wczoraj (waga 500 vs 10), a pytanie z wczoraj ma **10 razy większą szansę** niż pytanie rozwiązane dzisiaj (waga 10 vs 1).

### 5.2 Algorytm A-Res (Weighted Sampling without Replacement)

Dla każdego pytania kandydata wyliczany jest losowy klucz:
$$k = U^{1 / w} \quad \text{gdzie } U \in (0, 1) \text{ to } \text{Math.random()}$$

1. Pobieramy ID pytań z zapisanych kursów (`content.db`) oraz ich `last_answered_at` (`user.db`).
2. Dla każdego pytania wyliczamy wagę $w$ i klucz $k = \operatorname{Math.pow}(\operatorname{Math.random}(), 1 / w)$.
3. Sortujemy kandydatów malejąco po kluczu $k$.
4. Pobieramy pierwsze $N$ pytań (`challengeSize`) i przekazujemy do hydratacji.

**Zalety:**
- Matematycznie gwarantuje poprawny rozkład wag bez zwracania.
- Wykonanie w JavaScript dla całej bazy trwa $< 1\,\text{ms}$.
- Nigdy się nie zawiesza przy małej liczbie pytań — jeśli w puli są tylko pytania dzisiejsze, wszystkie mają wagę 1 i wylosują się bez błędu.
- Wyzwanie z pojedynczego kursu działa identycznie, ograniczając zbiór kandydatów do wybranego `course_id`.
- Lekcja (moduł): najpierw pytania nieopanowane, potem opanowane — losowo w obu grupach.

## 6. Znaczniki modułu

| Znacznik | Warunek |
|---|---|
| **Gotowy do egzaminu** | najlepszy wynik lekcji ≥ 90 % |
| **Prawie gotowy** | 60–89 % |
| **W toku** | < 60 % lub brak podejść |
| **Do powtórki: N** | liczba pytań modułu do powtórki |

Najlepszy wynik = najlepszy wynik z `quiz_attempts` modułu (pełna lekcja, min. 10 pytań).

## 7. Dzienny cel i passa

- **Cel dzienny:** 1, 2 albo 3 rodzaje ćwiczeń do wykonania danego dnia: *Lekcja*, *Wyzwanie*, *Powtórka*.
- **Passa (dni):** kolejne dni nauki. **Dziś** (zaimplementowane): dzień liczy się, gdy padła co najmniej jedna odpowiedź;
  passa przerwana (0 dni), jeśli ostatnia nauka była wcześniej niż wczoraj; doba wg czasu lokalnego urządzenia. **Docelowo** dzień liczy się po wykonaniu celu dziennego. Zamrożenie passy: 2 żetony, odnawiane co miesiąc.
- **Rekord:** najwięcej **poprawnych odpowiedzi z rzędu bez błędu** (zaimplementowane; osobna miara od passy w dniach). Bieżąca seria poprawnych (`run`) zeruje się po błędzie.

## 8. Tabele (`user.db`) — plan

Baza użytkownika jest w pełni rozdzielona od bazy treści `content.db` (brak kluczy obcych `FOREIGN KEY` między bazami; kluczem złączenia w kodzie jest `question_id` UUIDv5).

```sql
enrollments   (course_id PK, enrolled_at)               -- zastępuje settings.enrolled z AsyncStorage
question_state(question_id PK, streak_correct, last_correct, seen_count, wrong_count, last_answered_at, interval_days, due_at, updated_at)
answer_log    (id PK, attempt_id, question_id, is_correct, chosen_options, answered_at)   -- dopisywana, nigdy nie kasowana
quiz_attempts (id PK, module_id, kind('lesson'|'challenge'|'review'|'exam'), score, total_questions, duration_seconds, started_at, completed_at)
user_stats    (id=1, xp, level, streak, best_streak, last_active_date, freeze_tokens, display_name, minigame_unlocked)
daily_goals   (date PK, target_exercises, done_lesson, done_challenge, done_review, is_completed)
daily_xp      (date PK, xp_earned)                      -- historia dzienna do wykresów aktywności
settings      (key PK, value)                           -- lang, lessonSize, challengeSize, accent, sound_enabled, reminders_enabled
```

- Indeks: `CREATE INDEX idx_question_state_due ON question_state(due_at);`
- Stabilność ID: zob. `DB_CONTENT_PLAN.md` (aliasy, `retired`).
- Aktualizacja `content.db` (nowe wydanie treści) nie narusza stanu nauki w `user.db`.
- Opcja „Wyzeruj postępy” w Ustawieniach wykonuje czyszczenie wyłącznie `user.db`.

## 9. Kolejność wdrożenia

1. `user.db` + repozytoria (`QuestionState`, `Stats`) pod istniejące hooki; migracja `progress.v1` i `settings.v1` z AsyncStorage.
2. XP/poziomy/rangi + ekran podsumowania wyniku (animacja paska XP, modal nowej rangi).
3. SRS (drabinka stałych odstępów) + kolejka powtórek na Starcie + plakietki „N due”.
4. Algorytm wyzwania A-Res (selekcja ważona wg `last_answered_at`).
5. Karta dnia na Starcie z determinizmem daty i stanami maskotki.
6. Profil użytkownika z imieniem, rangą i statystykami.
7. Tryb egzaminu z zegarem i flagowaniem pytań.

*(Uwaga: ścieżka startowa dla nowych użytkowników jest pominięta — nowi użytkownicy od razu widzą aktywną kartę dnia na Starcie).*

## 10. Specyfikacja elementów zaawansowanych (PLAN)

### 10.1 Karta dnia (na Starcie)

Karta motywacyjna na samej górze ekranu startowego (zawsze aktywna, nie jest blokowana przez onboarding) łącząca maskotkę, status dnia i wezwanie do działania:
- **Determinizm dzienny:** funkcja `hashDate(YYYY-MM-DD)` zapewnia wyświetlanie tego samego cytatu przez cały dzień roboczy.
- **Hierarchia stanów (od najwyższego priorytetu):**
  1. `goal_complete` / `goal_complete_delight`: cel dzienny zrobiony $\rightarrow$ maskotka: `sleeping` lub `trophy`.
  2. `streak_at_risk`: godzina $\ge$ 18:00, passa $> 0$, dzisiaj jeszcze brak nauki $\rightarrow$ maskotka: `alert` („Passa wisi na włosku!”).
  3. `review_due`: `dueCount > 0` $\rightarrow$ maskotka: `thinking` („Czeka {dueCount} pytań do powtórzenia”).
  4. `daily_goal`: `goalRemaining > 0` $\rightarrow$ maskotka: `working` („Tylko {goalRemaining} ćwiczeń dzieli Cię od dzisiejszego celu”).
  5. `resume`: zapisany aktywny kurs $\rightarrow$ maskotka: `wave` („Kontynuuj kurs {courseName}”).
  6. `streak`: trwająca passa $\rightarrow$ maskotka: `streak` („Passa trwa: {streakDays} dni”).
  7. `general`: sentencje ogólne z puli.
- **Pula sentencji:** zbiór krótkich sentencji motywacyjnych z szablonami `{dueCount}`, `{streakDays}`, `{goalRemaining}`, `{courseName}`.
- **Ukryta minigra:** 7 szybkich dotknięć maskotki w ciągu 2,5 sekundy $\rightarrow$ dźwięk ładowania, wibracja haptic, ustawienie `minigame_unlocked = 1` w `user_stats` i nawigacja do `/minigame`.

### 10.2 Brief produkcyjny dla maskotki

Grafiki z zewnętrznych źródeł nie wchodzą do repozytorium — maskotka zostanie przygotowana od zera wg poniższej specyfikacji:
- **Format:** SVG lub przezroczyste PNG 512×512 px. Styl spójny z ciemnym motywem aplikacji (tło `#0B0B0F`, akcent `#7950F2`, stal `#1C3A4B`).
- **Komponent:** do czasu dostarczenia plików komponent `MascotImage({ pose, size })` renderuje wektorowy placeholder.
- **Zestaw 15 póz:**
  - `main` — uśmiechnięta postać (profil, ekran startowy).
  - `thinking` — zamyślona (zaległe powtórki).
  - `streak` — energiczna, płomień passy (aktywna passa).
  - `alert` — skupiona, czujna (zagrożona passa po 18:00).
  - `sleeping` — zwinięta do snu (cel dzienny osiągnięty).
  - `trophy` — z pucharem (nowy rekord, ukończenie kursu).
  - `working` — przy pracy (cel dzienny w toku).
  - `wave` — macha (powitanie po nieobecności).
  - `examready` — salutuje (opanowanie modułu $\ge 90\%$).
  - `encourage` — kciuk w górę (po błędnej odpowiedzi w quizie).
  - `oops` — zdziwiona, zmoknięta (seria błędów).
  - `celebrate` — radosny skok, serpentyny (nowy poziom lub ranga).
  - `reminders` — z dzwonkiem (ustawienia powiadomień).
  - `goal` — z proporcem (nowy cel tygodniowy).
  - `big` — naładowana energią, iskry (odblokowanie minigry).

### 10.3 Profil użytkownika

- **Dane:** pole `display_name` (edytowalne z przyciskiem Zapisz), aktualna ranga i poziom, pasek XP do następnego poziomu (`Level 12 · 5850 XP`).
- **Gablota osiągnięć i statystyki:** ranga, poziom, aktualna passa dni, rekord poprawnych z rzędu bez błędu (`bestRun`), łączna liczba opanowanych pytań.

### 10.4 Ekran podsumowania wyniku

- **Przekaz:** zamiast surowego wyniku punktowego nagłówek brzmi: **„N pytań utrwalonych!”**.
- **Animacja XP:** płynny przyrost `+XP` na animowanym pasku poziomu `[ 340 / 500 XP ]`.
- **Awans rangi:** przy przekroczeniu progu poziomu (5, 10, 15, 20, 23, 30) pełnoekranowy modal awansu z nową rangą, dźwiękiem awansu i maskotką `celebrate`.
- **Bilans SRS:** podsumowanie: „X pytań odsuniętych na za 3/8/20/50 dni”, „Y pytań wróci jutro”.
- **Przegląd błędów:** lista pytań, w których padł błąd, z przyciskiem szybkiego podejrzenia poprawnej odpowiedzi i wyjaśnienia.

### 10.5 Dźwięki

Dźwięki są podzielone na dwie niezależne kategorie:
1. **Dźwięki interfejsu:** poprawna odpowiedź, błąd, awans, ładowanie ukrytej minigry. Wyciszane przełącznikiem w Ustawieniach (`sound_effects_enabled`).
2. **Próbki dźwiękowe jako treść kursu:** odtwarzane na planszach teorii i w pytaniach odsłuchowych. **Niezależne od przełącznika efektów interfejsu**, bo są materiałem dydaktycznym.

### 10.6 Przypomnienia lokalne (Daily Reminders)

Obsługiwane lokalnie przez `expo-notifications` (bez konieczności backendu):
1. **Strażnik passy:** jeśli passa $\ge 1$ i do godz. 18:30 nie było aktywności $\rightarrow$ powiadomienie z wezwaniem do ratowania passy.
2. **Kolejka powtórek:** jeśli o godz. 10:00 rano `dueCount >= 5` $\rightarrow$ powiadomienie: „Czeka na Ciebie {dueCount} pytań do powtórzenia”.
3. Po zrealizowaniu celu dziennego powiadomienia na dany dzień są automatycznie wyciszane.

### 10.7 Tryb egzaminu

Tryb symulacji egzaminu końcowego (parametry poniżej są przykładowe i mają być konfigurowalne):
- **Arkusz egzaminacyjny:** 75 pytań losowanych z puli z zachowaniem proporcji działów tematycznych.
- **Brak natychmiastowej oceny:** brak podświetlania kolorami po zaznaczeniu opcji i brak wyjaśnień w trakcie testu.
- **Ograniczenie czasowe:** zegar odliczający czas (np. 60 minut) z ostrzeżeniem przy 5 minutach do końca.
- **Pasek nawigacyjny:** możliwość flagowania pytań („Wrócę do tego pytania”) oraz szybki skok do pytań pominiętych.
- **Protokół końcowy:** wynik (próg zdawalności $\ge 85\%$) z rozbiciem na działy wiedzy i listą błędnych pytań.

## 11. Stan obecny w kodzie

### Wdrożone: odpowiedź po dotknięciu

Ustawienie `instantAnswer` (Ustawienia → Quiz), domyślnie wyłączone. Włączone: w pytaniach **jednokrotnego** wyboru dotknięcie odpowiedzi od razu ją sprawdza,
a przycisk „Sprawdź" znika. Pytania wielokrotnego wyboru zawsze wymagają przycisku. Wyłączone: wybór odpowiedzi + przycisk (zachowanie domyślne).

## 12. Słownik terminów (glossary)

Terminy z krótką definicją, które aplikacja podkreśla w tekście pytania i wyjaśnienia. W bazie jest już pole `glossary_suppress_until_answered` przy pytaniach
(lista terminów, których nie podkreśla się przed odpowiedzią); sama tabela terminów i dymki są planem.

**Plan wdrożenia:**
1. Tabela `glossary_terms(id, lang, term, aliases JSON, definition, category)` w `content.db`, loader w `seed_content_db.py`.
2. Segmentowanie tekstu pytania i wyjaśnienia: dopasowanie fraz bez rozróżniania wielkości liter, dłuższe frazy najpierw, na granicach słów.
3. Terminy z `glossary_suppress_until_answered` nie są podkreślane, dopóki pytanie nie zostanie sprawdzone (żeby definicja nie zdradzała odpowiedzi).
4. Podkreślenie + dymek z definicją (dotknięcie, zamknięcie dotknięciem poza dymkiem).
5. Słownik dla każdego języka kursu przygotować osobno.
