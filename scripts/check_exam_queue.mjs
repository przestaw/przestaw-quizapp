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
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = join(root, 'src', 'learning', 'examQueue.ts');
const require = createRequire(import.meta.url);

// Kompilacja do katalogu w node_modules/.cache (ignorowany przez git), sprzątany na końcu.
const out = join(root, 'node_modules', '.cache', 'check-exam-queue');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let failed = 0;
try {
  const tsc = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '--outDir', out, '--rootDir', join(root, 'src'), '--module', 'commonjs', '--target', 'es2020', '--strict', '--skipLibCheck', '--ignoreConfig', source],
    { encoding: 'utf8' },
  );
  if (tsc.status !== 0) {
    console.error(tsc.stdout || tsc.stderr);
    throw new Error('Kompilacja src/learning/examQueue.ts nie powiodła się.');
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

  console.log(`\n${passed} ok, ${failed} błędów`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
