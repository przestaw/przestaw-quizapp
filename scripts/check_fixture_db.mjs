// Uruchomienie: npm run check:fixture   (kompiluje repo.ts z atrapą ./content opartą o node:sqlite)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const work = mkdtempSync(join(root, 'db', '.fixture-'));
const fixture = join(work, 'content.db');
let content;
try {
  const py = spawnSync('python3', [join(root, 'scripts', 'make_fixture_db.py'), fixture], { encoding: 'utf8' });
  if (py.status !== 0) {
    throw py.error ?? new Error(py.stderr || py.stdout);
  }

  const src = join(work, 'src');
  const out = join(work, 'out');
  mkdirSync(src);
  copyFileSync(join(root, 'src', 'db', 'repo.ts'), join(src, 'repo.ts'));
  copyFileSync(join(root, 'src', 'db', 'types.ts'), join(src, 'types.ts'));
  copyFileSync(join(root, 'src', 'db', 'widgets.ts'), join(src, 'widgets.ts'));
  // atrapa ./content: ten sam interfejs co expo-sqlite (getAllAsync/getFirstAsync), ale nad node:sqlite
  writeFileSync(join(src, 'content.ts'), `
declare const require: (m: string) => any;
declare const process: { env: Record<string, string | undefined> };
export interface ContentDb {
  close(): void;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
}
let db: ContentDb | null = null;
export function closeContentDb() {
  db?.close();
  db = null;
}
export async function getContentDb(): Promise<ContentDb> {
  if (!db) {
    const { DatabaseSync } = require('node:sqlite');
    const conn = new DatabaseSync(process.env.FIXTURE_DB, { readOnly: true });
    db = {
      close: () => conn.close(),
      async getAllAsync<T>(sql: string, params: unknown[] = []) { return conn.prepare(sql).all(...params) as T[]; },
      async getFirstAsync<T>(sql: string, params: unknown[] = []) { return (conn.prepare(sql).get(...params) ?? null) as T | null; },
    };
  }
  return db;
}
`);
  const tsc = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--strict', '--skipLibCheck', '--ignoreConfig',
      join(src, 'repo.ts'), join(src, 'types.ts'), join(src, 'content.ts')],
    { encoding: 'utf8' },
  );
  if (tsc.status !== 0) {
    throw tsc.error ?? new Error(tsc.stdout || tsc.stderr);
  }

  process.env.FIXTURE_DB = fixture;
  content = require(join(out, 'content.js'));
  const repo = require(join(out, 'repo.js'));

  const exercised = new Set();
  const call = (name, ...args) => {
    exercised.add(name);
    return repo[name](...args);
  };

  let passed = 0;
  const test = async (name, fn) => {
    await fn();
    passed++;
    console.log('  ok  ' + name);
  };

  const COURSE = 'fixture-course';
  const MODULE = 'fixture-module';
  const QIDS = ['fixture-q1', 'fixture-q2', 'fixture-q3'];

  await test('Kursy: jeden kurs EN z egzaminem i licznikami z bazy', async () => {
    const courses = await call('getCourses');
    assert.equal(courses.length, 1);
    const c = courses[0];
    assert.equal(c.id, COURSE);
    assert.equal(c.title, 'Fixture');
    assert.equal(c.lang, 'en');
    assert.equal(c.kind, 'quiz');
    assert.equal(typeof c.iconImageId, 'number');
    assert.equal(c.moduleCount, 1);
    assert.equal(c.questionCount, 3);
    assert.deepEqual(c.exam, { questions: 3, minutes: 2, passPercent: 50 });
    assert.deepEqual(await call('getCourse', COURSE), c);
    assert.equal(await call('getCourse', 'missing'), undefined);
  });

  await test('Moduły: lista i pojedynczy moduł', async () => {
    const mods = await call('getModules', COURSE);
    assert.equal(mods.length, 1);
    assert.deepEqual(mods[0], { id: MODULE, courseId: COURSE, title: 'Basics', description: 'First module', kind: 'quiz', imageId: null, questionCount: 3 });
    assert.deepEqual(await call('getModule', MODULE), mods[0]);
    assert.equal(await call('getModule', 'missing'), undefined);
  });

  await test('Id pytań: moduł, kurs po modułach, kursy', async () => {
    assert.deepEqual(await call('getModuleQuestionIds', MODULE), QIDS);
    assert.deepEqual(await call('getQuestionIdsByModule', COURSE), { [MODULE]: QIDS });
    const byCourse = await call('getQuestionIdsByCourses', [COURSE]);
    assert.deepEqual(Object.keys(byCourse), [COURSE]);
    assert.deepEqual([...byCourse[COURSE]].sort(), QIDS);
    assert.deepEqual(await call('getQuestionIdsByCourses', []), {});
  });

  await test('Pytania: opcje, multi, język, grafiki uzasadnienia; isCorrect', async () => {
    const qs = await call('getQuestionsByIds', [QIDS[2], 'missing', QIDS[0], QIDS[1]]);
    assert.deepEqual(qs.map((q) => q.id), [QIDS[2], QIDS[0], QIDS[1]]);
    const [q3, q1, q2] = qs;
    for (const q of qs) assert.equal(q.lang, 'en');
    assert.equal(q1.multi, false);
    assert.equal(q2.multi, true);
    assert.equal(q1.options.length, 3);
    assert.equal(q3.options.length, 2);
    assert.deepEqual(q1.options.map((o) => o.text), ['Blue', 'Green', 'Red']);
    assert.deepEqual(q1.glossarySuppress, ['widget']);
    assert.equal(q1.explanationImages.length, 1);
    assert.equal(q1.explanationImages[0].caption, 'A dot');
    assert.equal(q1.hint, 'Think twice');
    assert.deepEqual(await call('getQuestionsByIds', []), []);
    assert.equal(call('isCorrect', q1, ['fixture-q1-o0']), true);
    assert.equal(call('isCorrect', q1, ['fixture-q1-o1']), false);
    assert.equal(call('isCorrect', q2, ['fixture-q2-o2', 'fixture-q2-o0']), true);
    assert.equal(call('isCorrect', q2, ['fixture-q2-o0']), false);
  });

  await test('Teoria: powiązania pytania i drzewo rozdziałów z opcjami, znacznikiem i widżetem', async () => {
    assert.deepEqual(await call('getTheoryLinksForQuestion', QIDS[0]), [{ targetId: 'fixture-fig-text', title: 'Text card' }]);
    assert.deepEqual(await call('getTheoryLinksForQuestion', QIDS[1]), []);
    const theory = await call('getTheory');
    assert.equal(theory.length, 1);
    const ch = theory[0];
    assert.equal(ch.id, 'fixture-chapter');
    assert.deepEqual(ch.options, { itemLabel: 'Item' });
    assert.deepEqual(ch.children, []);
    assert.deepEqual(ch.figures.map((f) => f.id), ['fixture-fig-widget', 'fixture-fig-text']);
    const [chart, text] = ch.figures;
    assert.deepEqual(chart.body, [{ widget: 'bar-chart', params: { title: 'T', max: 2, series: [{ name: 'a', color: '#fff' }], groups: [{ label: 'g', values: [1] }] } }]);
    assert.equal(chart.tag, null);
    assert.equal(chart.imageId, null);
    assert.equal(text.subtitle, 'Sub');
    assert.deepEqual(text.tag, { label: 'L', tone: 'gold' });
    assert.equal(typeof text.imageId, 'number');
    assert.deepEqual(text.extraImages, []);
  });

  await test('Postacie i maskotka: sytuacja -> poza -> grafika', async () => {
    const avatars = await call('getAvatars');
    assert.equal(avatars.length, 1);
    assert.equal(avatars[0].id, 'fixture-avatar');
    assert.equal(avatars[0].name, 'Robin');
    assert.deepEqual(await call('getMascotImageIds'), { 'fixture-avatar': { default: avatars[0].imageId } });
  });

  await test('Rangi, teksty UI, dźwięk, słownik', async () => {
    assert.deepEqual(await call('getRanks'), [{ id: 'novice', minLevel: 1 }, { id: 'expert', minLevel: 5 }]);
    assert.deepEqual(await call('getUiTexts'), { en: { 'rank.novice': 'Novice', 'rank.expert': 'Expert' } });
    const sound = await call('getSound', 1);
    assert.equal(sound.mime, 'audio/wav');
    assert.ok(sound.data instanceof Uint8Array && sound.data.length > 0);
    assert.equal(await call('getSound', 999), null);
    assert.deepEqual(await call('getGlossary', 'en'), [
      { id: 'widget', term: 'widget', definition: 'A small generic thing.', category: 'general', aliases: ['widgets'] },
    ]);
    assert.deepEqual(await call('getGlossary', 'pl'), []);
  });

  await test('Każda eksportowana funkcja repo.ts jest sprawdzona na fixture', () => {
    const untested = Object.keys(repo).filter((k) => typeof repo[k] === 'function' && !exercised.has(k));
    assert.deepEqual(untested, [], `dodaj test dla: ${untested.join(', ')}`);
  });

  await test('Demo PL/EN: start, quiz, egzamin i karty powiązane z pytaniami', async () => {
    // Start a fresh repository: the mascot lookup is cached for the app session.
    content.closeContentDb();
    process.env.FIXTURE_DB = join(root, 'assets', 'db', 'content.db');
    delete require.cache[join(out, 'repo.js')];
    const demo = require(join(out, 'repo.js'));
    const avatars = await demo.getAvatars();
    const mascots = await demo.getMascotImageIds();
    assert.ok(avatars.length && avatars.every(a => mascots[a.id]?.default));
    const texts = await demo.getUiTexts();
    const ranks = await demo.getRanks();
    const courses = await demo.getCourses();
    assert.deepEqual(courses.map(c => c.lang).sort(), ['en', 'pl']);
    const chapters = await demo.getTheory();
    for (const c of courses) {
      assert.ok(ranks.length && ranks.every(r => texts[c.lang][`rank.${r.id}`]));
      const terms = await demo.getGlossary(c.lang);
      const chapter = chapters.find(ch => ch.id === c.id);
      assert.equal(chapter.lang, c.lang);
      const cards = chapter.figures;
      const ids = (await demo.getQuestionIdsByCourses([c.id]))[c.id];
      assert.ok(c.exam.questions > 0 && c.exam.questions <= ids.length);
      const questions = await demo.getQuestionsByIds(ids);
      assert.equal(questions.length, c.questionCount);
      assert.ok(questions.some(q => q.multi) && questions.some(q => !q.multi));
      for (const q of questions) {
        assert.equal(q.lang, c.lang);
        assert.ok(q.hint && q.explanation);
        assert.ok(q.glossarySuppress.some(id => terms.some(t => t.id === id)));
        const correct = q.options.filter(o => o.correct).length;
        assert.ok(correct > 0 && correct < q.options.length);
        assert.equal(q.multi, correct > 1);
        const links = await demo.getTheoryLinksForQuestion(q.id);
        assert.ok(links.some(link => cards.some(f => f.id === link.targetId && f.body.some(b => b.text))));
      }
    }
  });

  console.log(`\n${passed} testów OK`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  content?.closeContentDb();
  rmSync(work, { recursive: true, force: true });
}
