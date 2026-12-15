# AGENT.resume

## Szybki start

- Repozytorium: prywatna baza `przestaw/przestaw-quizapp`.
- Gałąź zapasowa: `backup/2026-12-15-all-work`.
- Ostatni commit bazowy: `e905e91` (`docs: audyt i mapowanie v0.1.0`).
- Po sklonowaniu przejdź na gałąź:
  `git switch backup/2026-12-15-all-work`.

## Cel repozytorium

To neutralna baza kodu aplikacji quizowej przepisywana z Kotnik Sailing bez
jego treści i grafiki tematycznej. Repozytorium używa tego
samego fundamentu Expo / React Native / SQLite, ale ma dane testowe.

Stan migracji:

- przepisano 10 z 168 commitów źródłowych;
- obecny kamień aplikacji to v0.1.0;
- kod obejmuje szkielet Android/Expo, kursy, moduły, quiz, ustawienia,
  podstawową teorię i postępy;
- treści Kotnika nie są przenoszone — zastępują je dane z `content/test`;
- kolejne commity źródłowe należy wybierać z mapowania, nie kopiować hurtem.

## Punkt kontynuacji

1. Przeczytaj `README.md`.
2. Przeczytaj `doc/MIGRACJA.md` i zacznij od pierwszego commita źródłowego bez
   wiersza mapowania.
3. Przeczytaj `doc/AUDYT.md`; zachowaj uwagi z kodu odziedziczonego, zamiast
   naprawiać je poza uzgodnionym przebiegiem.
4. Zatwierdź zakres kolejnego kamienia i jego checki przed wykonaniem.
5. Po każdym przepisanym commicie aktualizuj mapowanie i audyt zgodnie z
   przyjętą metodą commit po commicie.

Źródło procesu: `doc/PROMPT_BAZA_WSPOLNA.md` w gałęzi zapasowej Kotnik
Sailing. Kotnik jest źródłem do odczytu podczas przepisywania; QuizApp jest
miejscem zapisu.

## Wnioski z audytu v0.1.0

Na ten moment audyt wymienia 33 uwagi:

- 28 otwartych;
- 3 naprawione później w źródle;
- 2 uproszczone w bazie;
- brak uwag krytycznych;
- 6 otwartych uwag ważnych.

Najważniejsze obszary przed utrzymywaniem produkcyjnym to połykanie błędów
odczytu/zapisu, atomowość zapisu postępów, testy dat i losowania, walidacja
seeda oraz podpis release kluczem debugowym. Nie poprawiaj ich automatycznie,
jeśli kolejna część zadania ma pozostać zgodna z historią źródła; wpisz lub
aktualizuj audyt i zrób zmianę dopiero w miejscu wskazanym przez plan.

## Katalogi `.anchor` i `.enola`

Te katalogi należą do lokalnego workspace Kotnik Sailing i nie są częścią tego
repozytorium. `.anchor` zapisywało stan sesji, a `.enola` snapshot
architektury do analizy agentowej. Ten plik zawiera potrzebne podsumowanie
i zastępuje je podczas wznowienia po zwykłym `git clone`.

## Granice

- Nie dodawaj treści, grafik, dźwięków ani danych osobowych z Kotnika.
- Zachowuj neutralne nazwy i dane testowe.
- Nie uruchamiaj `expo prebuild --clean`.
- Buildy, testy i instalacje wykonuj tylko po jawnym poleceniu użytkownika.
- Nie twórz pushy, PR ani kolejnych remote bez jawnego polecenia.

## Stan weryfikacji

- Prywatne repo z gałęziami `main` i `backup/2026-12-15-all-work` istnieje.
- W tej bazie nie uruchomiono nowych buildów ani testów po publikacji.
- Następny krok to wyznaczenie kamienia migracji po v0.1.0 i kontynuacja mapowania.
