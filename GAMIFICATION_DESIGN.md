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
- **Passa:** kolejne dni z wykonanym celem; w statystykach bieżąca i najlepsza passa. Zamrożenie passy: 2 żetony, odnawiane co miesiąc.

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
