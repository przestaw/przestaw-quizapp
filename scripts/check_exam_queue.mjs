// Testy kolejki egzaminu próbnego (Etap B1, doc/PLAN_ETAP_B.md) — czysty moduł src/learning/examQueue.ts.
// Uruchomienie: node scripts/check_exam_queue.mjs
//
// Oczekiwane API (wszystkie funkcje czyste, stan niemutowalny — każda akcja zwraca NOWY obiekt stanu):
//   createExamQueue(questionIds: string[]): ExamQueueState
//   select(state, questionId, optionIds: string[]): state   — wersja robocza odpowiedzi; [] czyści wybór;
//                                                            id spoza egzaminu → wyjątek
//   selected(state, questionId?): string[]                   — wybór roboczy (domyślnie bieżącego pytania), [] gdy brak
//   next(state) / back(state): state                         — na końcu / na początku kolejki: bez zmian
//   postpone(state): state                                   — „Na koniec”: bieżące pytanie wypada ze swojego miejsca
//                                                            i trafia za ostatnie; bieżącym staje się następne
//                                                            (na ostatnim pytaniu kolejki: bez zmian)
//   current(state): string                                   — id bieżącego pytania
//   isLast(state): boolean                                   — bieżące pytanie jest ostatnie w kolejce
//   unanswered(state): string[]                              — pytania bez wyboru (lub z []), w kolejności losowania
//   finalize(state): { questionId, optionIds }[] | null      — jednorazowy wynik: każde pytanie dokładnie raz,
//                                                            w kolejności losowania, brak odpowiedzi = [].
//                                                            DECYZJA: ponowne wywołanie dla tego samego obiektu
//                                                            stanu zwraca null (nie rzuca) — UI nie zapisze drugi raz.
// Moduł nie importuje bazy, Reacta ani expo: odpowiedzi robocze nie trafiają do user.db przed finalize.
import assert from 'node:assert/strict';
import ts from 'typescript';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = join(root, 'src', 'learning', 'examQueue.ts');
const require = createRequire(import.meta.url);

const out = mkdtempSync(join(root, 'scripts', '.exam-'));
let failed = 0;
try {
  const { paths } = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8')).compilerOptions;
  const options = ts.parseJsonConfigFileContent({
    files: [source, join(root, 'src/learning/index.ts')],
    compilerOptions: {
      outDir: out, rootDir: join(root, 'src'), module: 'commonjs', target: 'es2020',
      strict: true, skipLibCheck: true, jsx: 'react-jsx', noEmitOnError: true, paths,
    },
  }, ts.sys, root);
  const program = ts.createProgram(options.fileNames, options.options);
  const diagnostics = [...options.errors, ...program.emit().diagnostics];
  if (diagnostics.length) {
    throw new Error(ts.formatDiagnostics(diagnostics, ts.createCompilerHost(options.options)));
  }
  const q = require(join(out, 'learning', 'examQueue.js'));

  let passed = 0;
  const test = (name, fn) => {
    try {
      fn();
      passed++;
      console.log('  ok  ' + name);
    } catch (e) {
      failed++;
      console.error('  BŁĄD  ' + name + '\n        ' + String(e?.message ?? e).split('\n').join('\n        '));
    }
  };
  const ids = (n) => Array.from({ length: n }, (_, i) => `q${i + 1}`);
  /** Kolejność pytań widziana przez użytkownika przy samym „Dalej” od bieżącej pozycji do końca. */
  const walk = (s) => {
    const seen = [q.current(s)];
    while (!q.isLast(s)) {
      s = q.next(s);
      seen.push(q.current(s));
    }
    return seen;
  };
  const deepCopy = (v) => JSON.parse(JSON.stringify(v, (_, x) => (x instanceof Map ? [...x] : x instanceof Set ? [...x] : x)));

  test('API: moduł eksportuje wszystkie funkcje kolejki', () => {
    for (const fn of ['createExamQueue', 'select', 'selected', 'next', 'back', 'postpone', 'current', 'isLast', 'unanswered', 'finalize']) {
      assert.equal(typeof q[fn], 'function', `brak eksportu ${fn}`);
    }
  });

  test('start: pierwsze pytanie, kolejność losowania, „Dalej” przechodzi 1..N', () => {
    const s = q.createExamQueue(ids(4));
    assert.equal(q.current(s), 'q1');
    assert.equal(q.isLast(s), false);
    assert.deepEqual(walk(s), ['q1', 'q2', 'q3', 'q4']);
  });

  test('granice: „Wstecz” na pierwszym i „Dalej” na ostatnim nic nie zmieniają', () => {
    let s = q.createExamQueue(ids(3));
    s = q.back(s);
    assert.equal(q.current(s), 'q1');
    s = q.next(q.next(s));
    assert.equal(q.current(s), 'q3');
    assert.equal(q.isLast(s), true);
    s = q.next(s);
    assert.equal(q.current(s), 'q3');
    assert.equal(q.isLast(s), true);
  });

  test('jednopytaniowy egzamin: od razu ostatnie pytanie', () => {
    const s = q.createExamQueue(['jedyne']);
    assert.equal(q.current(s), 'jedyne');
    assert.equal(q.isLast(s), true);
  });

  test('wybór: zapisuje się w wersji roboczej i nadpisuje poprzedni; [] czyści', () => {
    let s = q.createExamQueue(ids(3));
    assert.deepEqual(q.selected(s), []);
    s = q.select(s, 'q1', ['a']);
    assert.deepEqual(q.selected(s), ['a']);
    assert.deepEqual(q.selected(s, 'q1'), ['a']);
    s = q.select(s, 'q1', ['b', 'c']);
    assert.deepEqual([...q.selected(s, 'q1')].sort(), ['b', 'c']);
    s = q.select(s, 'q1', []);
    assert.deepEqual(q.selected(s, 'q1'), []);
    assert.deepEqual(q.unanswered(s), ['q1', 'q2', 'q3']);
  });

  test('wybór: id pytania spoza egzaminu → wyjątek', () => {
    const s = q.createExamQueue(ids(2));
    assert.throws(() => q.select(s, 'obce', ['a']));
  });

  test('„Wstecz” zachowuje poprzedni wybór, a „Dalej” wraca do wyboru następnego pytania', () => {
    let s = q.createExamQueue(ids(3));
    s = q.select(s, 'q1', ['q1-b']);
    s = q.next(s);
    s = q.select(s, 'q2', ['q2-a', 'q2-c']);
    s = q.next(s);
    s = q.back(s);
    assert.equal(q.current(s), 'q2');
    assert.deepEqual(q.selected(s), ['q2-a', 'q2-c']);
    s = q.back(s);
    assert.equal(q.current(s), 'q1');
    assert.deepEqual(q.selected(s), ['q1-b']);
    s = q.next(q.next(s));
    assert.equal(q.current(s), 'q3');
    assert.deepEqual(q.selected(s), []);
  });

  test('„Na koniec”: pytanie wypada ze swojego miejsca i trafia za ostatnie; bieżącym jest następne', () => {
    let s = q.createExamQueue(ids(4));
    s = q.next(s); // q2
    s = q.postpone(s);
    assert.equal(q.current(s), 'q3');
    assert.deepEqual(walk(s), ['q3', 'q4', 'q2']);
    // „Wstecz” z q3 prowadzi do q1 — odłożone q2 nie stoi już na drugim miejscu.
    assert.equal(q.current(q.back(s)), 'q1');
  });

  test('po pytaniach 1..N „Dalej” prowadzi przez odłożone w kolejności odkładania', () => {
    let s = q.createExamQueue(ids(5));
    s = q.postpone(s); // q1 na koniec → bieżące q2
    s = q.next(s); // q3
    s = q.postpone(s); // q3 na koniec → bieżące q4
    assert.deepEqual(walk(s), ['q4', 'q5', 'q1', 'q3']);
    let t = s;
    while (!q.isLast(t)) t = q.next(t);
    assert.equal(q.current(t), 'q3');
  });

  test('ponowne „Na koniec” na odłożonym pytaniu przesuwa je znów na koniec', () => {
    let s = q.createExamQueue(ids(4));
    s = q.next(s); // q2
    s = q.postpone(s); // [q1 q3 q4 q2], bieżące q3
    s = q.postpone(s); // [q1 q4 q2 q3], bieżące q4
    s = q.next(s); // q2 (odłożone)
    assert.equal(q.current(s), 'q2');
    s = q.postpone(s); // [q1 q4 q3 q2], bieżące q3
    assert.equal(q.current(s), 'q3');
    assert.deepEqual(walk(s), ['q3', 'q2']);
  });

  test('„Na koniec” na ostatnim pytaniu kolejki nic nie zmienia', () => {
    let s = q.createExamQueue(ids(3));
    s = q.next(q.next(s));
    const after = q.postpone(s);
    assert.equal(q.current(after), 'q3');
    assert.equal(q.isLast(after), true);
    assert.equal(q.current(q.back(after)), 'q2');
  });

  test('odłożenie nie gubi wyboru roboczego', () => {
    let s = q.createExamQueue(ids(3));
    s = q.select(s, 'q1', ['x']);
    s = q.postpone(s);
    while (!q.isLast(s)) s = q.next(s);
    assert.equal(q.current(s), 'q1');
    assert.deepEqual(q.selected(s), ['x']);
  });

  test('unanswered: pytania bez wyboru w kolejności losowania (niezależnie od odkładania)', () => {
    let s = q.createExamQueue(ids(5));
    s = q.postpone(s); // q1 na koniec
    s = q.select(s, 'q2', ['a']);
    s = q.select(s, 'q4', ['b']);
    s = q.select(s, 'q5', ['c']);
    s = q.select(s, 'q5', []);
    assert.deepEqual(q.unanswered(s), ['q1', 'q3', 'q5']);
  });

  test('stan niemutowalny: akcje nie zmieniają poprzedniego stanu', () => {
    const s0 = q.createExamQueue(ids(3));
    const snap = deepCopy(s0);
    const s1 = q.select(s0, 'q1', ['a']);
    q.next(s1);
    q.postpone(s1);
    q.back(s1);
    assert.deepEqual(deepCopy(s0), snap);
    assert.equal(q.current(s0), 'q1');
    assert.deepEqual(q.selected(s0, 'q1'), []);
    assert.deepEqual(q.selected(s1, 'q1'), ['a']);
  });

  test('finalize: każde pytanie dokładnie raz, w kolejności losowania; brak odpowiedzi = []', () => {
    let s = q.createExamQueue(ids(4));
    s = q.select(s, 'q1', ['a']);
    s = q.postpone(s); // q1 na koniec
    s = q.select(s, 'q3', ['b', 'c']);
    s = q.next(s); // q3
    s = q.postpone(s); // q3 na koniec
    const answers = q.finalize(s);
    assert.ok(Array.isArray(answers));
    assert.deepEqual(answers.map((a) => a.questionId), ['q1', 'q2', 'q3', 'q4']);
    const by = Object.fromEntries(answers.map((a) => [a.questionId, [...a.optionIds].sort()]));
    assert.deepEqual(by, { q1: ['a'], q2: [], q3: ['b', 'c'], q4: [] });
  });

  test('finalize: jednorazowy — drugie wywołanie dla tego samego stanu zwraca null', () => {
    let s = q.createExamQueue(ids(2));
    s = q.select(s, 'q2', ['a']);
    assert.ok(Array.isArray(q.finalize(s)));
    assert.equal(q.finalize(s), null);
    assert.equal(q.finalize(s), null);
  });

  test('finalize: egzamin bez żadnej odpowiedzi — wszystkie pytania z pustą odpowiedzią (liczone jako błędne)', () => {
    const answers = q.finalize(q.createExamQueue(ids(3)));
    assert.deepEqual(answers, [
      { questionId: 'q1', optionIds: [] },
      { questionId: 'q2', optionIds: [] },
      { questionId: 'q3', optionIds: [] },
    ]);
  });

  test('wersje robocze nie trafiają do bazy: moduł nie importuje db/user/expo/react', () => {
    const imports = [...readFileSync(source, 'utf8').matchAll(/(?:from|import|require\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    const forbidden = imports.filter((m) => /(^|\/)(db|user)(\/|$)|expo|react|sqlite|async-storage/.test(m));
    assert.deepEqual(forbidden, [], 'niedozwolone importy: ' + forbidden.join(', '));
  });

  // Prawdziwa fasada i repozytorium, SQLite w pamięci zamiast natywnego sterownika Expo.
  const db = new DatabaseSync(':memory:');
  const mock = (id, exports) => { require.cache[require.resolve(id)] = { exports, loaded: true }; };
  mock('expo-sqlite', { openDatabaseAsync: async () => ({
    execAsync: (sql) => db.exec(sql),
    getFirstAsync: (sql, params = []) => db.prepare(sql).get(...params),
    getAllAsync: (sql, params = []) => db.prepare(sql).all(...params),
    runAsync: (sql, params = []) => ({ lastInsertRowId: db.prepare(sql).run(...params).lastInsertRowid }),
    withTransactionAsync: async (fn) => {
      db.exec('BEGIN');
      try { await fn(); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  }) });
  const settings = { saveExams: false, lessonSize: 2, challengeSize: 2 };
  mock(join(out, 'i18n'), { tNow: key => key });
  mock(join(out, 'lib/settings'), { getSettings: () => settings });
  const content = new DatabaseSync(':memory:');
  mock(join(out, 'db/content'), { CONTENT_VERSION: 'test-version', getContentDb: async () => ({
    getFirstAsync: (sql, params = []) => content.prepare(sql).get(...params),
    getAllAsync: (sql, params = []) => content.prepare(sql).all(...params),
  }) });
  mock(join(out, 'db/repo'), {
    ...require(join(out, 'db/repo')),
    getRanks: async () => [],
    isCorrect: (_, selected) => selected[0] === 'a',
  });
  const user = require(join(out, 'user/repo'));
  const { finishSession, answerQuestion, getDueCount, setEnrolled,
    buildExam, buildLesson, buildChallenge, buildReview, getExportQuestions } = require(join(out, 'learning'));
  const session = async (kind, questions) => ({
    attemptId: await user.startAttempt({ kind, moduleId: null }), kind, moduleId: null, questions, log: [],
  });
  const value = (sql) => Object.values(db.prepare(sql).get())[0];
  const exam = await session('exam', [{ id: 'q1' }, { id: 'q2' }]);
  const snapshot = q.finalize(q.select(q.createExamQueue(ids(2)), 'q1', ['a']));
  await assert.rejects(user.recordAnswers([]), /brak odpowiedzi/);
  await assert.rejects(finishSession(exam, snapshot.slice(0, 1)), /niekompletna/);
  await assert.rejects(user.completeAttempt(exam.attemptId), /niekompletny/);
  db.exec(`CREATE TRIGGER fail_answer BEFORE INSERT ON answer_log WHEN NEW.question_id = 'q2'
           BEGIN SELECT RAISE(ABORT, 'write failed'); END`);
  await assert.rejects(finishSession(exam, snapshot), /write failed/);
  assert.equal(value('SELECT completed_at FROM quiz_attempts'), null);
  assert.equal(value('SELECT COUNT(*) FROM answer_log'), 0);
  assert.equal(value('SELECT COUNT(*) FROM question_state'), 0);
  assert.equal(value('SELECT xp FROM user_stats'), 0);
  assert.deepEqual(exam.log, []);
  const lesson = await session('lesson', [{ id: 'q2' }]);
  await assert.rejects(answerQuestion(lesson, lesson.questions[0], ['a']), /write failed/);
  assert.deepEqual(lesson.log, []);
  db.exec(`DROP TRIGGER fail_answer;
           CREATE TRIGGER fail_close BEFORE UPDATE ON quiz_attempts BEGIN SELECT RAISE(ABORT, 'close failed'); END`);
  await assert.rejects(finishSession(exam, snapshot), /close failed/);
  assert.equal(value('SELECT COUNT(*) FROM answer_log'), 0);
  assert.equal(value('SELECT COUNT(*) FROM question_state'), 0);
  assert.equal(value('SELECT xp FROM user_stats'), 0);
  assert.deepEqual(exam.log, []);
  db.exec('DROP TRIGGER fail_close');
  const result = await finishSession(exam, snapshot);
  assert.equal(result.exam.answered, 1);
  assert.equal(result.exam.correct, 1);
  assert.equal(result.summary.total, 2);
  assert.equal(value('SELECT xp FROM user_stats'), 17);
  assert.equal(value('SELECT COUNT(*) FROM answer_log'), 2);
  await answerQuestion(lesson, lesson.questions[0], ['a']);
  await assert.rejects(answerQuestion(lesson, lesson.questions[0], ['a']), /powtórzona/);
  assert.equal((await finishSession(lesson)).summary.total, 1);
  assert.equal(value('SELECT xp FROM user_stats'), 32);
  assert.equal(value('SELECT SUM(xp) FROM daily_xp'), 32);
  console.log('  ok  SQLite: niepełny egzamin, wycofanie zapisu i ponowienie egzaminu oraz lekcji bez duplikatów');
  passed++;

  // Zapis przebiegu egzaminu (ustawienie saveExams).
  const chosen = (attemptId) => db.prepare('SELECT chosen_options AS c FROM answer_log WHERE attempt_id = ? ORDER BY id').all(attemptId).map((r) => r.c);
  assert.deepEqual(chosen(exam.attemptId), ['[]', '[]']);
  assert.deepEqual(chosen(lesson.attemptId), ['["a"]']);
  assert.equal(value('SELECT COUNT(*) FROM exam_records'), 0);
  console.log('  ok  saveExams wyłączone: egzamin bez wybranych opcji i bez przebiegu, lekcja bez zmian');
  passed++;

  settings.saveExams = true;
  const opt = (id, correct) => ({ id, correct });
  const exam2 = {
    ...(await session('exam', [
      { id: 'q3', options: [opt('b', false), opt('a', true)] },
      { id: 'q4', options: [opt('c', true), opt('a', false)] },
    ])),
    courseId: 'demo', startedAt: 1000,
  };
  const snap2 = q.finalize(q.select(q.createExamQueue(['q3', 'q4']), 'q3', ['a']));
  const xpBefore = value('SELECT xp FROM user_stats');
  db.exec(`CREATE TRIGGER fail_record BEFORE INSERT ON exam_records BEGIN SELECT RAISE(ABORT, 'record failed'); END`);
  await assert.rejects(finishSession(exam2, snap2), /record failed/);
  assert.equal(value('SELECT xp FROM user_stats'), xpBefore);
  assert.equal(value(`SELECT COUNT(*) FROM answer_log WHERE attempt_id = ${exam2.attemptId}`), 0);
  assert.equal(value(`SELECT completed_at FROM quiz_attempts WHERE id = ${exam2.attemptId}`), null);
  db.exec('DROP TRIGGER fail_record');
  const result2 = await finishSession(exam2, snap2);
  assert.equal(result2.exam.correct, 1);
  const xpAfter = value('SELECT xp FROM user_stats');
  assert.ok(xpAfter > xpBefore);
  await finishSession(exam2, snap2);
  await assert.rejects(finishSession({ ...exam2, log: [] }, snap2), /brak otwartej/);
  assert.equal(value('SELECT xp FROM user_stats'), xpAfter);
  assert.equal(value('SELECT SUM(xp) FROM daily_xp'), xpAfter);
  assert.equal(value('SELECT COUNT(*) FROM exam_records'), 1);
  assert.deepEqual(chosen(exam2.attemptId), ['["a"]', '[]']);
  const [record] = await user.getExamRecords('demo');
  assert.deepEqual(record, {
    attemptId: exam2.attemptId, courseId: 'demo', contentVersion: 'test-version', startedAt: 1000,
    finishedAt: record.finishedAt, questionOrder: ['q3', 'q4'], skipped: ['q4'], score: 1, total: 2,
    questions: [
      { id: 'q3', moduleId: null, options: ['b', 'a'], selected: ['a'], correct: ['a'] },
      { id: 'q4', moduleId: null, options: ['c', 'a'], selected: [], correct: ['c'] },
    ],
  });
  assert.ok(record.finishedAt >= 1000);
  assert.deepEqual(await user.getExamRecords('other'), []);
  assert.deepEqual(await user.getSkippedInExams('demo'), ['q4']);
  assert.deepEqual(await user.getWrongIds(['q1', 'q2', 'q3', 'q4']), []);
  settings.saveExams = false;
  const exam3 = await session('exam', [{id:'q1'}, {id:'q2'}]);
  await finishSession(exam3, q.finalize(q.select(q.createExamQueue(ids(2)), 'q1', ['b'])));
  assert.deepEqual(chosen(exam3.attemptId), ['[]', '[]']);
  assert.deepEqual(await user.getWrongIds(['q1','q2']), ['q1']);
  const repeat = await session('lesson', [{id:'q1'}]);
  await answerQuestion(repeat, repeat.questions[0], ['a']);
  assert.deepEqual(await user.getWrongIds(['q1','q2']), ['q1']);
  console.log('  ok  saveExams włączone: przebieg z kolejnością opcji, wyborem, poprawnymi i pominiętymi; ponowienie po błędzie liczy XP raz');
  passed++;

  const { getImage, getSceneImages } = require(join(out, 'db/images'));
  content.exec(readFileSync(join(root, 'db', 'schema_content.sql'), 'utf8'));
  content.exec(`
    INSERT INTO courses (id,slug,lang,source_bank,title,exam_questions,exam_minutes,exam_pass_percent)
      VALUES ('demo','demo','en','test','Demo',2,1,50);
    INSERT INTO modules (id,course_id,title) VALUES ('m','demo','Module');
    INSERT INTO images (id,sha256,mime,width,height,bytes,data) VALUES (1,'a','image/png',1,1,3,x'89504E');
    INSERT INTO questions (id,text,status,image_id,image_alt_text)
      VALUES ('a','A','published',1,'Figure A'), ('b','B','published',1,'Figure B');
    INSERT INTO module_questions VALUES ('m','a',1), ('m','b',2);
  `);
  const images = questions => Object.fromEntries(questions.map(item => [item.id, item.imageId]));
  assert.deepEqual(images((await buildExam('demo')).questions), { a: 1, b: 1 });
  assert.equal((await getImage(1)).uri, 'data:image/png;base64,iVBO');
  const scene = {
    background: { day: { image: 1 }, night: { image: 1 } },
    items: [{ image: { day: 1, night: 99 } }],
  };
  assert.deepEqual((await getSceneImages(scene, 'day')).items, ['data:image/png;base64,iVBO']);
  await assert.rejects(getSceneImages(scene, 'night'), /Invalid scene bitmap: 99/);
  console.log('  ok  egzamin bez tabeli wariantów: zwykłe grafiki');
  passed++;

  const xml = '<svg viewBox="0 0 40 30"><text>Żółć 90°</text></svg>';
  const bytes = Buffer.from(xml);
  content.prepare(`INSERT INTO images (id,sha256,mime,width,height,bytes,data)
    VALUES (2,'b','image/svg+xml',40,30,?,?)`).run(bytes.length, bytes);
  content.exec(`
    CREATE TABLE question_exam_images (question_id TEXT PRIMARY KEY REFERENCES questions(id), image_id INTEGER NOT NULL REFERENCES images(id));
    INSERT INTO question_exam_images VALUES ('a',2);
  `);
  const variant = (await buildExam('demo')).questions;
  assert.deepEqual(images(variant), { a: 2, b: 1 });
  assert.equal(variant.find(item => item.id === 'a').imageAlt, 'Figure A');
  assert.deepEqual(await getImage(2), { xml, width: 40, height: 30 });
  assert.deepEqual(images((await buildLesson('m')).questions), { a: 1, b: 1 });
  assert.deepEqual(images((await buildChallenge('demo')).questions), { a: 1, b: 1 });
  assert.deepEqual(images(await getExportQuestions('demo', 'all')), { a: 1, b: 1 });
  await setEnrolled('demo', true);
  db.exec("INSERT INTO question_state (question_id,due_at,updated_at) VALUES ('a','2000-01-01',1)");
  assert.deepEqual(images((await buildReview()).questions), { a: 1 });
  db.exec("DELETE FROM question_state WHERE question_id = 'a'");
  await setEnrolled('demo', false);
  console.log('  ok  wariant SVG UTF-8 tylko na egzaminie; brak wpisu, nauka i eksport: zwykłe grafiki');
  passed++;

  db.exec(`CREATE TRIGGER fail_enroll BEFORE INSERT ON enrollments BEGIN SELECT RAISE(ABORT, 'enrollment failed'); END`);
  await assert.rejects(setEnrolled('demo', true), /enrollment failed/);
  assert.deepEqual(user.getEnrolledIds(), []);
  db.exec('DROP TRIGGER fail_enroll');
  await setEnrolled('demo', true);
  assert.deepEqual(user.getEnrolledIds(), ['demo']);
  assert.equal(value('SELECT course_id FROM enrollments'), 'demo');
  assert.equal(await getDueCount(), 0);
  db.exec('ALTER TABLE question_state RENAME TO unavailable');
  await assert.rejects(getDueCount(), /no such table: question_state/);
  content.close();
  db.close();
  console.log('  ok  SQLite: zapis na kurs dopiero po sukcesie, błąd odczytu powtórek nie zwraca zera');
  passed++;
  console.log(`\n${passed} ok, ${failed} błędów`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
