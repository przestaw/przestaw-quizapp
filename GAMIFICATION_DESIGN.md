# GAMIFICATION_DESIGN — poziomy, powtórki, wyzwania

Propozycja do zatwierdzenia. W kodzie są już: ustawienia (język, rozmiar lekcji i wyzwania, kolor belek), zapis na kurs (`enrolled`)
i wyzwanie z zapisanych kursów. Reszta (poziomy, powtórki, dzienne cele) czeka na `user.db`. Wszystkie liczby poniżej są propozycją.

## 1. Pojęcia

| Pojęcie | Znaczenie |
|---|---|
| **Kurs** | zbiór modułów; użytkownik może się na niego **zapisać** (`enrolled`) |
| **Moduł** | grupa pytań w kursie; pytanie może należeć do kilku modułów (M:N) |
| **Lekcja** | sesja z jednego modułu, **15 / 30 / 45 / 60** pytań (ustawienie); moduł z mniejszą liczbą daje wszystkie |
| **Wyzwanie** | **5 / 10 / 15 / 20 / 30** losowych pytań z **zapisanych** kursów (ustawienie) |
| **Powtórka** | pytania, których termin powtórki minął, z zapisanych kursów |

## 2. Stan pytania jest jeden (M:N)

Wszystko opiera się na `question_id`, nie na parze (moduł, pytanie):

- `question_state(question_id PK, last_correct, seen, wrong, streak_ok, ease, interval_days, due_at)` — **jeden wiersz na pytanie**.
- Błąd tego samego pytania w module A i w module B zapisuje się w `answer_log` dwa razy (z kontekstem modułu), ale **stan i karta powtórki są jedne**.
  Odpowiedzi z jednego dnia liczą się do powtórek raz (drugi błąd tego dnia nie przesuwa terminu w tył).
- Metryki modułu (postęp, najlepszy wynik, gotowość, liczba pytań do powtórki) liczone w locie: `module_questions ⨝ question_state`.
  Pytanie wspólne dla dwóch modułów zalicza się w obu naraz.

**„Opanowane" (dziś):** ostatnia odpowiedź na pytanie była poprawna. Liczniki na Starcie i w „Moje kursy" biorą pod uwagę tylko pytania
**zapisanych** kursów. Docelowo „opanowane" = stopień powtórek ≥ 3 (interwał ≥ 8 dni).

## 3. Poziomy i XP

- **XP za odpowiedź:** +15 za poprawną, +2 za błędną. Premia za passę w wyzwaniu: +5 co 5 poprawnych z rzędu.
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

Komunikat o nowej randze pojawia się na ekranie wyniku po przekroczeniu progu.

## 4. Powtórki

Wariant SM-2 z drabiną odstępów:

```
interwały bazowe (dni):  1 → 3 → 8 → 20 → 50 → 120   (×ease/2.5 po stopniu 3)
poprawna:   stopień +1, due_at = dziś + interwał, ease +0.05 (max 3.0)
błędna:     stopień = 0 (interwał 1), ease −0.2 (min 1.3), „wrong" +1
```

- Po odpowiedzi w quizie ekran pokazuje termin następnej powtórki (z `interval_days`).
- **Powtórka** (przycisk na Starcie z liczbą pytań) = pytania z `due_at <= dziś` z zapisanych kursów, najbardziej zaległe najpierw, do `challengeSize`.
- Plakietka z liczbą pytań do powtórki na module.

## 5. Wyzwanie

- Źródło: pytania `published`, moduły `quiz`, kursy z `enrolled`. Brak zapisanych kursów → przycisk wyłączony z podpowiedzią.
- Dziś: czysty `ORDER BY RANDOM()` (zaimplementowane).
- Docelowo wagi: **50 %** pytania jeszcze niewidziane lub ostatnio błędne, **30 %** zaległe powtórki, **20 %** losowe opanowane (utrwalenie). Gdy kategoria jest pusta, reszta przejmuje jej udział.
- Wyzwanie z jednego kursu (przycisk na ekranie kursu) działa tak samo, ale ogranicza się do tego kursu.
- Lekcja (moduł): najpierw pytania nieopanowane (zaimplementowane), potem opanowane — losowo w obu grupach.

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
- **Passa (dni):** kolejne dni nauki. **Dziś** (zaimplementowane): dzień liczy się, gdy padła co najmniej jedna odpowiedź; passa przerwana (0 dni), jeśli ostatnia nauka była wcześniej niż wczoraj;
  doba wg czasu lokalnego urządzenia. **Docelowo** dzień liczy się po wykonaniu celu dziennego. Zamrożenie passy: 2 żetony, odnawiane co miesiąc.
- **Rekord:** najwięcej **poprawnych odpowiedzi z rzędu bez błędu** (zaimplementowane; osobna miara od passy w dniach). Bieżąca seria poprawnych (`run`) zeruje się po błędzie.

## 8. Tabele (`user.db`) — plan

```sql
enrollments   (course_id PK, enrolled_at)               -- zastępuje settings.enrolled z AsyncStorage
question_state(question_id PK, seen, wrong, streak_ok, ease, interval_days, due_at, last_correct, updated_at)
answer_log    (id, question_id, module_id, session_id, correct, answered_at)   -- dopisywana, nigdy nie kasowana
quiz_attempts (id, module_id, kind('lesson'|'challenge'|'review'), total, correct, started_at, completed_at)
user_stats    (id=1, xp, level, streak, best_streak, last_active_date, freeze_tokens)
daily_goals   (date PK, target, done_lesson, done_challenge, done_review)
settings      (key PK, value)                           -- lang, lessonSize, challengeSize, accent, display_name
```

`question_id` bez klucza obcego do `content.db` (bazy osobne); stabilność ID: zob. `DB_CONTENT_PLAN.md` (aliasy, `retired`).

## 9. Kolejność wdrożenia

1. `user.db` + repozytoria (`QuestionState`, `Stats`) pod istniejące hooki; migracja `progress.v1` i `settings.v1` z AsyncStorage.
2. XP/poziomy/rangi + ekran wyniku (podsumowanie, XP, nowa ranga).
3. Powtórki + termin następnej powtórki + przycisk „Powtórka" na Starcie.
4. Znaczniki modułów (najlepszy wynik, gotowość, liczba do powtórki) + dzienny cel i passa.
5. Wyzwanie z wagami; tryb egzaminu na czas (osobno).

## 10. Do rozpisania (TODO)

Elementy, których jeszcze nie ma w aplikacji i które wymagają osobnej specyfikacji (wygląd, dane, zależności). Większość zależy od `user.db` i powtórek (sekcje 4 i 8).

| Element | Opis | Zależności / uwagi |
|---|---|---|
| **Karta dnia** | Karta na Starcie: komunikat dnia, liczba pytań do powtórki, przycisk „Powtórka", maskotka | powtórki (liczba zaległych) |
| **Ścieżka startowa** | Kilka przystanków dla nowego użytkownika, nagroda na końcu | onboarding, zapis postępu ścieżki |
| **Maskotka** | Postać na Starcie, w ustawieniach i na ekranie wyniku, kilka póz (passa, świętowanie, zachęta, pomyłka) | **Własna maskotka zostanie wygenerowana osobno.** Do tego czasu w interfejsie tylko placeholder (prosta ikona); żadne obrazy z zewnętrznych źródeł nie wchodzą do aplikacji. Do zaplanowania: zestaw póz (brief), format, rozmiar i miejsca użycia |
| **Profil z imieniem** | Awatar, ranga, poziom i XP, pole nazwy wyświetlanej | `user_stats.display_name`, poziomy i rangi (sekcja 3) |
| **Ekran wyniku** | Skuteczność w %, liczba utrwalonych pytań, XP, pasek do następnego poziomu, nowa ranga | XP i poziomy (sekcja 3), powtórki |
| **Dźwięki** | Przełącznik efektów: krótkie dźwięki za poprawną odpowiedź, ukończenie lekcji, awans | `expo-audio`; prawa do próbek opisać przed użyciem |
| **Przypomnienia** | Przełącznik: jedno powiadomienie dziennie, gdy są powtórki albo kończy się passa | `expo-notifications`, powtórki i passa |
| **Tryb egzaminu** | Wyłączona natychmiastowa ocena: odpowiedzi bez oceny, wynik na końcu | osobny tryb lekcji; **inny niż** „Odpowiedź po dotknięciu" (poniżej) |

### Wdrożone: odpowiedź po dotknięciu

Ustawienie `instantAnswer` (Ustawienia → Quiz), domyślnie wyłączone. Włączone: w pytaniach **jednokrotnego** wyboru dotknięcie odpowiedzi od razu ją sprawdza,
a przycisk „Sprawdź" znika. Pytania wielokrotnego wyboru zawsze wymagają przycisku. Wyłączone: wybór odpowiedzi + przycisk.

## 11. Słownik terminów (glossary)

Terminy z krótką definicją, które aplikacja podkreśla w tekście pytania i wyjaśnienia. Pytanie może mieć listę terminów, których nie podkreśla się przed odpowiedzią
(pole `glossary_suppress_until_answered`).

**Plan wdrożenia:**
1. Tabela `glossary_terms(id, lang, term, aliases JSON, definition, category)` w `content.db`, loader w `seed_content_db.py`.
2. Segmentowanie tekstu pytania i wyjaśnienia: dopasowanie fraz bez rozróżniania wielkości liter, dłuższe frazy najpierw, na granicach słów.
3. Terminy z `glossary_suppress_until_answered` nie są podkreślane, dopóki pytanie nie zostanie sprawdzone (żeby definicja nie zdradzała odpowiedzi).
4. Podkreślenie + dymek z definicją (dotknięcie, zamknięcie dotknięciem poza dymkiem).
5. Słownik dla każdego języka kursu przygotować osobno.
