export const pl = {
  // nawigacja
  'nav.start': 'Start',
  'nav.courses': 'Kursy',
  'nav.challenge': 'Wyzwania',
  'nav.theory': 'Teoria',
  'nav.settings': 'Ustawienia',
  'nav.modules': 'Moduły',
  'nav.lesson': 'Lekcja',

  // start
  'home.hello': 'Cześć!',
  'home.subtitle': 'Ucz się z pytaniami quizowymi.',
  'home.xp': 'XP',
  'home.streak': 'PASSA',
  'home.record': 'REKORD',
  'home.day': '{n} dzień',
  'home.days': '{n} dni',
  'home.statsLegend': 'Passa: dni nauki z rzędu. Rekord: najwięcej poprawnych odpowiedzi z rzędu, bez błędu.',
  'home.goal': 'Cel na dziś',
  'home.mastered': 'Opanowane: {good} / {total} pytań w zapisanych kursach ({done} odpowiedzianych)',
  'home.myCourses': 'Moje kursy',
  'home.noCourses': 'Nie jesteś zapisany na żaden kurs. Wejdź w Kursy i zapisz się na wybrany.',
  'home.courseProgress': 'Opanowane {good} / {total}',
  'home.quickStart': 'Szybki start',
  'home.challengeBtn': 'Wyzwanie: {n} losowych pytań',
  'home.pickCourse': 'Wybierz kurs',
  'home.needEnroll': 'Zapisz się na kurs, aby odblokować wyzwanie.',

  // kursy
  'courses.header': 'Kursy · {n}',
  'courses.counts': '{m} modułów · {q} pytań',
  'courses.enrolled': 'Zapisano',
  'courses.enroll': 'Zapisz się na kurs',
  'courses.unenroll': 'Wypisz się z kursu',
  'courses.random': 'Losowe pytania z kursu',
  'courses.soon': 'Wkrótce',
  'courses.progress': '{good} / {total} pytań',

  // quiz
  'quiz.lesson': 'Lekcja',
  'quiz.challenge': 'Wyzwanie',
  'quiz.check': 'Sprawdź',
  'quiz.next': 'Dalej',
  'quiz.finish': 'Zakończ',
  'quiz.correct': 'Dobrze!',
  'quiz.incorrect': 'Niepoprawnie',
  'quiz.explanation': 'WYJAŚNIENIE',
  'quiz.memoryAid': 'PODPOWIEDŹ',
  'quiz.multi': 'Wybierz wszystkie poprawne odpowiedzi.',
  'quiz.empty': 'Brak pytań do wyświetlenia.',
  'quiz.again': 'Jeszcze raz',
  'quiz.score': 'poprawnych odpowiedzi',

  // wyzwania
  'challenge.header': 'Wyzwanie mieszane',
  'challenge.desc': '{n} losowych pytań z kursów, na które jesteś zapisany. Poprawne odpowiedzi dają XP i budują passę.',
  'challenge.enrolledCount': 'Zapisane kursy: {n}',
  'challenge.none': 'Nie jesteś zapisany na żaden kurs. Zapisz się w zakładce Kursy.',
  'challenge.start': 'Start',
  'challenge.soon': 'Wkrótce',
  'challenge.soonText': 'Powtórki (SRS), tryb egzaminu na czas i poziomy — zob. GAMIFICATION_DESIGN.md.',

  // teoria
  'theory.header': 'Teoria',
  'theory.note': 'Plansze testowe wygenerowane skryptem.',
  'theory.count': 'Plansze: {n}',
  'theory.empty': 'Brak plansz w bazie.',
  'theory.close': 'Zamknij',

  // ustawienia
  'settings.language': 'Język interfejsu',
  'settings.languageDesc': 'Dotyczy przycisków i opisów aplikacji. Treść pytań zależy od kursu.',
  'settings.lessonSize': 'Rozmiar lekcji',
  'settings.lessonSizeDesc': 'Liczba pytań w jednej lekcji (module). Gdy moduł ma mniej pytań, dostaniesz wszystkie.',
  'settings.challengeSize': 'Rozmiar wyzwania',
  'settings.challengeSizeDesc': 'Liczba losowych pytań w wyzwaniu.',
  'settings.quiz': 'Quiz',
  'settings.instantAnswer': 'Odpowiedź po dotknięciu',
  'settings.instantAnswerDesc': 'W pytaniach jednokrotnego wyboru dotknięcie odpowiedzi od razu ją sprawdza. Wyłączone: odpowiedź zatwierdzasz przyciskiem. Pytania wielokrotnego wyboru zawsze wymagają przycisku.',
  'settings.accent': 'Kolor belek',
  'settings.accentDesc': 'Kolor nagłówków sekcji i zaznaczenia w menu.',
  'settings.data': 'Dane',
  'settings.dataDesc': 'Pytania i plansze są zapisane w bazie SQLite w aplikacji.',
  'settings.reset': 'Wyzeruj postępy',
  'settings.resetTitle': 'Wyzerować postępy?',
  'settings.resetBody': 'Tej operacji nie można cofnąć.',
  'settings.cancel': 'Anuluj',
  'settings.confirmReset': 'Wyzeruj',
  'settings.about': 'O aplikacji',
  'settings.questions': 'pytań',

  // kolory
  'accent.steel': 'Stalowy',
  'accent.violet': 'Fiolet',
  'accent.green': 'Zieleń',
  'accent.teal': 'Turkus',
  'accent.amber': 'Bursztyn',
  'accent.red': 'Czerwień',
  'accent.graphite': 'Grafit',

  // baza
  'gate.loading': 'Przygotowuję bazę pytań…',
  'gate.error': 'Nie udało się otworzyć bazy',
  'common.missingImage': 'Brak grafiki',
} as const;

export type Key = keyof typeof pl;
