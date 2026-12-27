// Anki renders the cards. QuizApp persists the deck in a separate database and runs the quiz.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const adapter = join(import.meta.dirname, 'anki', 'reference.py');
const python = process.env.ANKI_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const selected = process.argv[2] ?? 'all';
assert.ok(['all', 'v1', 'v2', 'v3'].includes(selected), 'Expected all, v1, v2 or v3');
console.log(`APKG: ${selected}, adapter: ${adapter}`);

const work = mkdtempSync(join(tmpdir(), 'quizapp-anki-'));
const decks = join(work, 'decks');
const bank = join(work, 'test.db');
const imported = join(work, 'anki.db');
const demo = join(root, 'assets', 'db', 'content.db');
const progress = new DatabaseSync(':memory:');
let content;
after(() => {
  content?.close();
  progress.close();
  rmSync(work, { recursive: true, force: true });
});

function run(command, args) {
  const p = spawnSync(command, args, { encoding: 'utf8', timeout: 60000 });
  if (p.error) throw p.error;
  if (p.signal || ![0, 2].includes(p.status)) throw Error(`${command} failed: ${p.signal || p.status}\n${p.stderr}`);
  return p;
}
const fixtures = run(python, [join(import.meta.dirname, 'anki', 'cases.py'), decks]);
assert.equal(fixtures.status, 0, fixtures.stderr);

// Same native engine as in the app. Only the Expo driver, device settings and translations are replaced.
const require = createRequire(import.meta.url);
require.extensions['.ts'] = (mod, path) => mod._compile(ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, path);
const mock = (id, exports) => { require.cache[require.resolve(id)] = { exports, loaded: true }; };
const sqlite = (db) => ({
  execAsync: (sql) => db.exec(sql),
  getFirstAsync: (sql, args = []) => db.prepare(sql).get(...args),
  getAllAsync: (sql, args = []) => db.prepare(sql).all(...args),
  runAsync: (sql, args = []) => ({ lastInsertRowId: db.prepare(sql).run(...args).lastInsertRowid }),
  withExclusiveTransactionAsync: (fn) => sqlite(db).withTransactionAsync(() => fn(sqlite(db))),
  withTransactionAsync: async (fn) => {
    db.exec('BEGIN');
    try { await fn(); db.exec('COMMIT'); }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  },
});
mock('expo-sqlite', { openDatabaseAsync: async () => sqlite(progress) });
mock('../src/db/content', { getContentDb: async () => sqlite(content), CONTENT_VERSION: 'test' });
mock('../src/lib/settings', { getSettings: () => ({ lessonSize: 10, challengeSize: 10, saveExams: false }) });
mock('../src/i18n', { tNow: (key) => key });
const quiz = require('../src/learning');
const user = require('../src/user/repo');
const { saveDeck, attachDecks } = require('../src/db/anki');
await quiz.initUserDb();

const answers = new Map([
  ['Łódź & żagiel\nKolor punktu?', 'Czarny'], ['Północ', 'North'], ['North', 'Północ'],
  ['[...] plus trzy = pięć.', 'Dwa'], ['Dwa plus trzy = [...].', 'pięć'], ['Stolica Czech?', 'Praga'],
]);
const cases = {
  v1: ['v1', 'v1-gaps', 'v1-stale'],
  v2: ['v2', 'v2-no-meta'],
  v3: ['v3', 'v3-extra'],
};
const damaged = ['v1-empty-back', 'v1-orphan', 'v1-lost-card', 'v1-lost-cloze', 'v1-truncated-image', 'v1-no-iend',
  'v2-broken', 'v2-no-image', 'v3-broken', 'v3-no-image', 'v3-future'];
const wanted = (name) => selected === 'all' || name.startsWith(selected);
async function importDeck(name) {
  const result = run(python, [adapter, join(decks, `${name}.apkg`)]);
  if (result.status === 2) throw Error(`Anki: ${result.stderr}`);
  const deck = JSON.parse(result.stdout);
  const db = new DatabaseSync(imported);
  try { return await saveDeck(sqlite(db), deck, 'pl'); }
  finally { db.close(); }
}
async function reset() {
  content?.close();
  rmSync(imported, { force: true });
  copyFileSync(demo, bank);
  content = new DatabaseSync(bank);
  await attachDecks(sqlite(content), imported);
}
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const ids = (questions) => new Set(questions.map((q) => q.id));
const correct = (q) => q.options.find((o) => o.text === answers.get(q.text));

test('QuizApp Basic: multiple answers remain separate and do not reveal the explanation', async () => {
  await reset();
  const db = new DatabaseSync(imported);
  try {
    const id = await saveDeck(sqlite(db), { title: 'Test', images: {}, cards: [
      { key: 'one', front: 'Which are even?', answers: ['2', '4'], explanation: 'Divisible by two.' },
      { key: 'two', front: 'First odd number?', answers: ['1'] },
    ] }, 'en');
    const questions = await quiz.getExportQuestions(id, 'all');
    const multi = questions.find((q) => q.multi);
    assert.equal(multi.explanation, 'Divisible by two.');
    assert.deepEqual(new Set(multi.options.map((o) => o.text)), new Set(['1', '2', '4']));
    const chosen = multi.options.filter((o) => o.text !== '1').map((o) => o.id);
    assert.equal(quiz.isCorrect(multi, chosen), true);
    assert.equal(quiz.isCorrect(multi, chosen.slice(0, 1)), false);
  } finally { db.close(); }
});

for (const name of Object.values(cases).flat().filter(wanted)) {
  test(`${name}: complete deck, native lesson, XP, review and exam`, async (t) => {
    await reset();
    const existing = await quiz.getExportQuestions('math-pl', 'all');
    await importDeck(name);
    await assert.rejects(importDeck(name), /ANKI_DUPLICATE/);
    content.close();
    content = new DatabaseSync(bank);
    await attachDecks(sqlite(content), imported);
    assert.equal(hash(readFileSync(bank)), hash(readFileSync(demo)));
    assert.deepEqual(content.prepare('PRAGMA foreign_key_check').all(), []);
    const courses = (await quiz.getCourseList()).map((row) => row.course);
    const course = courses.find((c) => c.title === 'Quiz próbny');
    assert.equal(course?.questionCount, 6);
    assert.ok(existing.length > 0);
    assert.deepEqual(await quiz.getExportQuestions('math-pl', 'all'), existing);
    const questions = await quiz.getExportQuestions(course.id, 'all');
    assert.equal(questions.length, answers.size);
    assert.deepEqual(new Set(questions.map((q) => q.text)), new Set(answers.keys()));
    for (const q of questions) {
      assert.ok(correct(q), q.text);
      assert.ok(quiz.isCorrect(q, [correct(q).id]));
      assert.ok(q.options.some((o) => !o.correct && o.text?.trim()));
      assert.equal(new Set(q.options.map((o) => o.text)).size, q.options.length);
      if (q.text.includes('[...]')) assert.match(q.explanation, /Dwa plus trzy = pięć\.\s+Dodawanie/);
    }
    const withImage = questions.filter((q) => q.imageId != null);
    assert.deepEqual(withImage.map((q) => q.text), ['Łódź & żagiel\nKolor punktu?']);
    const img = await quiz.getImageBytes(withImage[0].imageId);
    assert.equal(img.mime, 'image/png');
    assert.equal(hash(img.data), '431ced6916a2a21a156e38701afe55bbd7f88969fbbfc56d7fe099d47f265460');
    t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 0, 12, 12) });
    await quiz.resetUserData();
    await quiz.setEnrolled(course.id, true);
    const view = await quiz.getCourseView(course.id);
    assert.equal(view.modules.length, 1);
    const lesson = await quiz.openSession(view.modules[0].module.id);
    assert.deepEqual(ids(lesson.questions), ids(questions));
    for (const q of lesson.questions) {
      const wrong = q.text === 'Stolica Czech?';
      const choice = wrong ? q.options.find((o) => o.text !== 'Praga') : correct(q);
      assert.equal((await quiz.answerQuestion(lesson, q, [choice.id])).correct, !wrong);
    }
    const { summary, stats } = await quiz.finishSession(lesson);
    assert.deepEqual([summary.total, summary.correct, stats.xp], [6, 5, 77]);
    assert.deepEqual((await quiz.getExportQuestions(course.id, 'wrong')).map((q) => q.text), ['Stolica Czech?']);
    assert.equal((await user.getStates([...ids(questions)])).size, 6);
    assert.equal(await quiz.getDueCount(), 0);
    t.mock.timers.tick(24 * 60 * 60 * 1000);
    assert.equal(await quiz.getDueCount(), 6);
    assert.deepEqual(ids((await quiz.buildReview()).questions), ids(questions));
    assert.deepEqual(ids((await quiz.buildChallenge(course.id)).questions), ids(questions));
    const exam = await quiz.buildExam(course.id);
    assert.deepEqual(ids(exam.questions), ids(questions));
    const responses = exam.questions.map((q) => ({ questionId: q.id, optionIds: [correct(q).id] }));
    assert.equal((await quiz.finishSession(exam, responses)).exam.correct, 6);
  });
}

for (const name of [...damaged, 'v1-sql', 'v2-sql', 'v3-sql'].filter(wanted)) {
  test(`${name}: reject entire deck without changing existing data`, async () => {
    await reset();
    const writeFailure = name.endsWith('-sql');
    if (writeFailure) {
      const db = new DatabaseSync(imported);
      const before = db.prepare('SELECT count(*) AS n FROM questions').get().n;
      db.exec(`CREATE TRIGGER fail_last BEFORE INSERT ON questions
        WHEN (SELECT count(*) FROM questions) = ${before + 5}
        BEGIN SELECT RAISE(ABORT, 'late write failure'); END`);
      db.close();
    }
    const original = hash(readFileSync(imported));
    await assert.rejects(importDeck(name.replace(/-sql$/, '')), writeFailure ? /late write failure/ : /Anki:|Incomplete card/);
    assert.equal(hash(readFileSync(bank)), hash(readFileSync(demo)));
    assert.equal(hash(readFileSync(imported)), original);
    const db = new DatabaseSync(imported, { readOnly: true });
    try { assert.equal(hash(db.serialize()), original); }
    finally { db.close(); }
  });
}
