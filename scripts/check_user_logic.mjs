// Sprawdza funkcje czyste z src/user (SRS, XP, A-Res, passa) — kryterium akceptacji nr 1 z USER_DB_CONTRACT.md §11.
// Uruchomienie: npm run check:logic   (kompiluje src/user/*.ts tsc-em do katalogu tymczasowego i wykonuje asercje)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const out = mkdtempSync(join(tmpdir(), 'quiz-logic-'));
try {
  const tsc = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--strict', '--skipLibCheck', '--ignoreConfig',
      ...['theme/accents', 'theme/theme', 'user/schema', 'user/srs', 'user/xp', 'user/ares', 'user/stats', 'user/summary', 'learning/coach', 'learning/glossary', 'learning/exam', 'learning/options', 'db/widgets', 'lib/lightRhythm'].map((f) => join(root, 'src', `${f}.ts`))],
    { encoding: 'utf8' },
  );
  if (tsc.status !== 0) {
    console.error(tsc.stdout || tsc.stderr);
    process.exit(1);
  }
  const srs = require(join(out, 'user', 'srs.js'));
  const xp = require(join(out, 'user', 'xp.js'));
  const ares = require(join(out, 'user', 'ares.js'));
  const stats = require(join(out, 'user', 'stats.js'));
  const summary = require(join(out, 'user', 'summary.js'));
  const coach = require(join(out, 'learning', 'coach.js'));
  const glossary = require(join(out, 'learning', 'glossary.js'));
  const exam = require(join(out, 'learning', 'exam.js'));
  const { shuffleOptions, canRevealAnswer, revealedOptionIds } = require(join(out, 'learning', 'options.js'));
  const { readTheoryBody, replacesMainImage, selectBlocks } = require(join(out, 'db', 'widgets.js'));
  const { lampColor, windowSegments } = require(join(out, 'lib', 'lightRhythm.js'));

  let passed = 0;
  const test = (name, fn) => {
    fn();
    passed++;
    console.log('  ok  ' + name);
  };
  const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0);

  test('rytm zachowuje ilustrację, zmienia kolor i przycina ostatni błysk do okna', () => {
    const row = { code: 'AB', period_s: 3, on: [[0, 1, 'blue'], [1.5, 1, 'yellow']] };
    const [block] = readTheoryBody(JSON.stringify([{ widget: 'light-rhythm', params: { span_s: 6, rows: [row] } }]), 'a');
    assert.equal(block.widget, 'light-rhythm');
    assert.equal(replacesMainImage(block), false);
    assert.deepEqual([0, 1, 1.5, 2.5, 3].map(t => lampColor(row, t)), ['blue', null, 'yellow', null, 'blue']);
    assert.deepEqual(windowSegments(row, 3.5), [
      { start: 0, len: 1, color: 'blue' }, { start: 1.5, len: 1, color: 'yellow' }, { start: 3, len: 0.5, color: 'blue' },
    ]);
  });

  test('dwa wybory na karcie zmieniają obraz i nagłówek niezależnie, a wspólny wybór przechodzi na kolejną kartę', () => {
    const control = { choice: { name: 'set', options: [{ label: 'A' }, { label: 'B', title: 'Second' }] } };
    const blocks = readTheoryBody(JSON.stringify([
      { imageId: 1, when: { set: 0 } }, { imageId: 2, when: { set: 1, side: 0 } }, { imageId: 3, when: { set: 1, side: 1 } },
      { choice: { name: 'side', options: [{ label: 'X' }, { label: 'Y' }] } }, control,
    ]), 'options');
    const choices = new Map();
    const visible = () => selectBlocks(blocks, choices).blocks.filter(replacesMainImage).map(b => b.imageId);
    assert.deepEqual(visible(), [1]);
    choices.set('set', 1);
    assert.deepEqual(visible(), [2]);
    choices.set('side', 1);
    assert.deepEqual(visible(), [3]);
    assert.equal(selectBlocks([control], choices).title, 'Second');
    assert.equal(readTheoryBody(JSON.stringify([control, { when: { set: 2 } }]), 'invalid')[0].widget, 'unavailable');
  });

  test('wejście z pytania wybiera przykład i widok, a późniejszy wybór użytkownika ma pierwszeństwo', () => {
    const matrix = { axis: ['X', 'Y'], corner: 'a/b', swap: 'Swap', legend: 'Key', examples: 'Examples' };
    const cells = ['XX', 'XY', 'YX', 'YY'].map(label => ({ label, cell: '-' }));
    const choice = { name: 'pair', matrix, options: [...cells, { label: 'Example' }], initial: 1, byQuestion: { q: 4 } };
    const read = c => readTheoryBody(JSON.stringify([
      { choice: c }, { choice: { name: 'view', options: [{ label: 'A' }, { label: 'B' }], byQuestion: { q: 1 } } },
      { when: { pair: 4, view: 1 }, text: 'Example B' },
    ]), 'pairs');
    const body = read(choice);
    assert.equal(selectBlocks(body, new Map()).selected.get('pair'), 1);
    assert.equal(selectBlocks(body, new Map(), 'q').blocks[2].text, 'Example B');
    assert.equal(selectBlocks(body, new Map([['pair', 0]]), 'q').blocks.length, 2);
    assert.equal(read({ ...choice, byQuestion: { q: 5 } })[0].widget, 'unavailable');
    assert.equal(read({ ...choice, matrix: { ...matrix, axis: ['X', 'Y', 'Z'] } })[0].widget, 'unavailable');
  });

  test('kroki i panele wektorowe nie gubią tekstu ani kolejności bloków', () => {
    const flow = { widget: 'flow-steps', params: { steps: [{ label: 'One' }, { label: 'Two', text: 'B' }] } };
    const vector = { widget: 'vector-scene', params: { panels: [{ viewBox: '0 0 10 10', aspectRatio: 1, vectors: [{ from: [0, 0], to: [2, 1], color: 'red' }] }] } };
    const input = [{ panel: { blocks: [flow] } }, vector];
    const blocks = readTheoryBody(JSON.stringify(input), 'b');
    assert.deepEqual(blocks, input);
    assert.equal(replacesMainImage(blocks[1]), true);
  });

  test('błędny rytm i nieznany widżet nie ukrywają ilustracji ani sąsiedniego tekstu', () => {
    const invalid = { widget: 'light-rhythm', params: { span_s: 5, rows: [{ code: 'A', period_s: 0, on: [[0, 1, 'red']] }] } };
    const blocks = readTheoryBody(JSON.stringify([invalid, { widget: 'future', params: {}, text: 'A' }, { text: 'B' }]), 'c');
    assert.equal(blocks.some(replacesMainImage), false);
    assert.deepEqual(blocks.map(b => b.widget), ['unavailable', 'unavailable', undefined]);
    assert.deepEqual(blocks.slice(1).map(b => b.text), ['A', 'B']);
  });

  test('scena wymaga obu trybów i dodatniego kroku rysowania', () => {
    const rect = [0, 0, 320, 200];
    const item = {
      rect, image: { day: 3, night: 4 }, fade: [[0, 1], [1, 0]], foam: [5, 50, 60, 3, 10],
      lights: [[15, 5, 2, '#fff']], shapes: [{ t: 'circle', p: [15, 5, 2] }],
    };
    const params = { view: [320, 200], start: 'day', background: { day: { image: 1, rect }, night: { image: 2, rect } }, items: [item] };
    const read = () => readTheoryBody(JSON.stringify([{ widget: 'layer-scene', params }]), 'd')[0];
    assert.equal(read().widget, 'layer-scene');
    item.foam[4] = 0;
    assert.equal(read().widget, 'unavailable');
    item.foam[4] = 10;
    delete item.image.night;
    assert.equal(read().widget, 'unavailable');
  });

  test('panel z tłem i obrysem wymaga poprawnych wymiarów oraz odwołania do obrazu', () => {
    const sprite = { imageId: 2, rect: [1, 2, 3, 4], angle: -30, opacity: 0.6, outline: 'M1 2L4 2L3 6Z' };
    const panel = { viewBox: '0 0 8 8', aspectRatio: 1, background: { imageId: 1, rect: [0, 0, 8, 8] }, sprites: [sprite] };
    const read = () => readTheoryBody(JSON.stringify([{ widget: 'vector-scene', params: { panels: [panel] } }]), 'e')[0];
    assert.equal(read().widget, 'vector-scene');
    delete sprite.outline;
    assert.equal(read().widget, 'vector-scene');
    sprite.rect[3] = 0;
    assert.equal(read().widget, 'unavailable');
    sprite.rect[3] = 4;
    delete panel.background.imageId;
    assert.equal(read().widget, 'unavailable');
  });

  test('odtwarzanie: odrzucamy nakładające się czasy i brak odcinka dla symbolu', () => {
    const row = { pattern: 'ab', label: 'Sample', soundId: 1, spans: [[0, 1], [2, 4]] };
    const read = () => readTheoryBody(JSON.stringify([{ widget: 'sound-list', params: { rows: [row] } }]), 'f')[0];
    assert.equal(read().widget, 'sound-list');
    row.spans[1][0] = 0.75;
    assert.equal(read().widget, 'unavailable');
    row.spans.pop();
    assert.equal(read().widget, 'unavailable');
  });

  test('akcenty: kontrast tekstu i obramowań dla wszystkich zapisanych identyfikatorów', () => {
    const { ACCENTS } = require(join(out, 'theme', 'accents.js'));
    assert.deepEqual(ACCENTS.map(a => a.id), ['steel', 'violet', 'green', 'teal', 'amber', 'red', 'graphite']);
    // WCAG 2.2: niezależne obliczenie z końcowych, zaokrąglonych kanałów sRGB.
    const luminance = hex => {
      assert.match(hex, /^#[0-9a-f]{6}$/i);
      const [r, g, b] = hex.slice(1).match(/../g).map(channel => {
        const s = parseInt(channel, 16) / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (light, dark) => (luminance(light) + 0.05) / (luminance(dark) + 0.05);
    for (const { id, bar, line, accentText, fill, onFill } of ACCENTS) {
      assert.equal(onFill.toLowerCase(), '#ffffff', id);
      assert.ok(contrast(onFill, fill) >= 4.5, `${id}: przycisk`);
      for (const bg of ['#161616', bar]) {
        assert.ok(contrast(accentText, bg) >= 4.5, `${id}: tekst na ${bg}`);
      }
      if (contrast(line, bar) >= 4.5) assert.equal(accentText, line, id);
      for (const other of ACCENTS) {
        assert.ok(contrast(accentText, other.bar) >= 3, `${id}: obramowanie na ${other.id}`);
      }
    }
  });

  test('motyw RN: kolory i promienie zgodne z przestaw.css', () => {
    const { colors, radius } = require(join(out, 'theme', 'theme.js'));
    const css = readFileSync(join(root, 'theme/zensical_przestaw/overrides/assets/przestaw/przestaw.css'), 'utf8');
    const properties = css.matchAll(/--px-([\w-]+):\s*([^;]+);/g);
    const tokens = Object.fromEntries(Array.from(properties, ([, name, value]) => [name, value.trim().toLowerCase()]));
    const names = {
      bg: 'bg', panel: 'bg-raised', panelAlt: 'bg-card', text: 'fg', textDim: 'fg-muted',
      textSubtle: 'fg-subtle', border: 'line', borderStrong: 'line-strong',
    };
    for (const [key, name] of Object.entries(names)) assert.equal(colors[key].toLowerCase(), tokens[name], key);
    assert.equal(`${radius.card}px`, tokens.radius);
    assert.equal(`${radius.control}px`, tokens['radius-btn']);
    assert.equal(`${radius.pill}px`, tokens['radius-pill']);
  });

  test('teoria: rozmiary i interlinia z przestaw-reading.css', () => {
    const { reading } = require(join(out, 'theme', 'theme.js'));
    const css = readFileSync(join(root, 'theme/zensical_przestaw/overrides/assets/przestaw/przestaw-reading.css'), 'utf8');
    const check = (selector, style, unit, base) => {
      const rule = css.split(`${selector} {`)[1].split('}')[0];
      const size = Number(rule.match(new RegExp(`font-size:\\s*([\\d.]+)${unit};`))[1]) * base;
      const leading = Number(rule.match(/line-height:\s*([\d.]+);/)[1]);
      assert.equal(style.fontSize, Math.round(size), selector);
      assert.equal(style.lineHeight, Math.round(size * leading), selector);
    };
    check('.md-typeset', reading.body, 'rem', 20);
    check('.md-typeset h1', reading.title, 'em', reading.body.fontSize);
    check('.md-typeset table:not([class])', reading.inset, 'rem', 20);
  });

  test('user.db: aktualizacja zachowuje XP, passę i zapis na kurs, nie resetuje nieznanej wersji', () => {
    const { migrationSql } = require(join(out, 'user', 'schema.js'));
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE user_stats (xp INTEGER, streak_days INTEGER, last_active_date TEXT);
      INSERT INTO user_stats VALUES (70, 3, '2026-12-22');
      CREATE TABLE enrollments (course_id TEXT PRIMARY KEY, enrolled_at INTEGER);
      CREATE TABLE question_state (question_id TEXT PRIMARY KEY);
      CREATE TABLE answer_log (question_id TEXT, is_correct INTEGER, chosen_options TEXT);
      INSERT INTO enrollments VALUES ('demo', 1);
      PRAGMA user_version = 1;`);
    const upgrade = () => db.exec(migrationSql(db.prepare('PRAGMA user_version').get().user_version));
    upgrade();
    db.exec("INSERT INTO settings VALUES ('lang', 'en')");
    upgrade();
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 4);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'exam_records'").get().n, 1);
    assert.equal(db.prepare('SELECT xp FROM user_stats').get().xp, 70);
    assert.equal(db.prepare('SELECT last_goal_date FROM user_stats').get().last_goal_date, '2026-12-22');
    assert.equal(db.prepare('SELECT course_id FROM enrollments').get().course_id, 'demo');
    assert.equal(db.prepare('SELECT value FROM settings').get().value, 'en');
    assert.throws(() => migrationSql(99), /user.db/);
    assert.throws(() => migrationSql(undefined), /user.db/);
    db.close();

    // v2 → v4: dochodzi tabela exam_records, historia prób zostaje.
    const v2 = new DatabaseSync(':memory:');
    v2.exec(migrationSql(0));
    v2.exec(`DROP TABLE exam_records; ALTER TABLE question_state DROP COLUMN wrong_choice; PRAGMA user_version = 2;
      INSERT INTO quiz_attempts (kind, started_at, completed_at, score, total_questions) VALUES ('exam', 1, 2, 3, 4);`);
    v2.exec(migrationSql(2));
    assert.equal(v2.prepare('PRAGMA user_version').get().user_version, 4);
    assert.equal(v2.prepare('SELECT score FROM quiz_attempts').get().score, 3);
    assert.equal(v2.prepare('SELECT COUNT(*) AS n FROM exam_records').get().n, 0);
    v2.close();
  });

  test('v3 → v4: Anki uwzględnia udokumentowane błędy, nie zgaduje wyborów z pustej historii', () => {
    const { migrationSql } = require(join(out, 'user', 'schema.js'));
    const db = new DatabaseSync(':memory:');
    db.exec(migrationSql(0));
    db.exec(`ALTER TABLE question_state DROP COLUMN wrong_choice; PRAGMA user_version = 3;
      INSERT INTO quiz_attempts (kind, started_at) VALUES ('exam', 1);
      INSERT INTO question_state (question_id, updated_at, wrong_count) VALUES ('skip',1,1),('wrong',1,1),('ok',1,0);
      INSERT INTO answer_log (attempt_id,question_id,is_correct,chosen_options,answered_at)
        VALUES (1,'skip',0,'[]',1),(1,'wrong',0,'["b"]',1),(1,'ok',1,'["a"]',1);`);
    db.exec(migrationSql(3));
    assert.deepEqual(db.prepare('SELECT question_id FROM question_state WHERE wrong_choice = 1').all().map(r=>r.question_id), ['wrong']);
    assert.equal(db.prepare("SELECT wrong_count FROM question_state WHERE question_id = 'skip'").get().wrong_count, 1);
    db.close();
  });

  test('dayKey / addDays przez granicę miesiąca, roku i lutego', () => {
    assert.equal(srs.dayKey(at(2026, 1, 5)), '2026-01-05');
    assert.equal(srs.addDays('2026-01-31', 1), '2026-02-01');
    assert.equal(srs.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(srs.addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(srs.addDays('2026-03-01', -1), '2026-02-28');
    assert.equal(srs.daysBetween('2026-01-31', '2026-03-01'), 29);
  });

  test('SRS: drabinka 1→3→8→20→50→50 przy kolejnych poprawnych w kolejne dni', () => {
    let s = srs.EMPTY_STATE;
    const expected = [1, 3, 8, 20, 50, 50];
    expected.forEach((interval, i) => {
      s = srs.applyAnswer(s, true, at(2026, 3, 1 + i * 60));
      assert.equal(s.intervalDays, interval, `krok ${i}`);
      assert.equal(s.dueAt, srs.addDays(srs.dayKey(at(2026, 3, 1 + i * 60)), interval));
      assert.equal(s.streakCorrect, i + 1);
    });
  });

  test('SRS: błąd resetuje streak, interwał 1 dzień, termin jutro; licznik błędów rośnie', () => {
    let s = srs.EMPTY_STATE;
    s = srs.applyAnswer(s, true, at(2026, 3, 1));
    s = srs.applyAnswer(s, true, at(2026, 3, 2));
    s = srs.applyAnswer(s, false, at(2026, 3, 5));
    assert.equal(s.streakCorrect, 0);
    assert.equal(s.intervalDays, 1);
    assert.equal(s.dueAt, '2026-03-06');
    assert.equal(s.wrongCount, 1);
    assert.equal(s.seenCount, 3);
    assert.equal(s.lastCorrect, false);
  });

  test('SRS: druga odpowiedź tego samego dnia NIE zmienia harmonogramu (to samo pytanie w dwóch modułach)', () => {
    let s = srs.applyAnswer(srs.EMPTY_STATE, true, at(2026, 3, 1, 9));
    const before = { streak: s.streakCorrect, interval: s.intervalDays, due: s.dueAt };
    s = srs.applyAnswer(s, false, at(2026, 3, 1, 20));
    assert.equal(s.streakCorrect, before.streak);
    assert.equal(s.intervalDays, before.interval);
    assert.equal(s.dueAt, before.due);
    assert.equal(s.wrongCount, 1);
    assert.equal(s.seenCount, 2);
    assert.equal(s.lastCorrect, false);
  });

  test('SRS: opanowane od 3 poprawnych z rzędu; isDue porównuje dni', () => {
    let s = srs.EMPTY_STATE;
    for (let i = 0; i < 2; i++) s = srs.applyAnswer(s, true, at(2026, 4, 1 + i * 10));
    assert.equal(srs.isMastered(s), false);
    s = srs.applyAnswer(s, true, at(2026, 4, 30));
    assert.equal(srs.isMastered(s), true);
    assert.equal(srs.isDue({ dueAt: '2026-05-01' }, '2026-05-01'), true);
    assert.equal(srs.isDue({ dueAt: '2026-05-02' }, '2026-05-01'), false);
    assert.equal(srs.isDue({ dueAt: null }, '2026-05-01'), false);
  });

  test('XP: +15 / +2; poziom co 500; rangi na progach', () => {
    assert.equal(xp.xpForAnswer(true), 15);
    assert.equal(xp.xpForAnswer(false), 2);
    assert.deepEqual(xp.levelFromXp(0), { level: 1, xpIntoLevel: 0, xpPerLevel: 500 });
    assert.equal(xp.levelFromXp(499).level, 1);
    assert.equal(xp.levelFromXp(500).level, 2);
    assert.equal(xp.levelFromXp(11005).level, 23);
    assert.equal(xp.levelFromXp(11005).xpIntoLevel, 5);
    assert.equal(xp.levelFromXp(-10).level, 1);
    // Progi rang są danymi (content.db: ranks); logika wybiera ostatni osiągnięty próg niezależnie od kolejności.
    const ranks = [{ id: 'r3', minLevel: 20 }, { id: 'r1', minLevel: 1 }, { id: 'r2', minLevel: 5 }];
    const expected = { 1: 'r1', 4: 'r1', 5: 'r2', 19: 'r2', 20: 'r3', 99: 'r3' };
    for (const [lvl, rank] of Object.entries(expected)) assert.equal(xp.rankForLevel(Number(lvl), ranks), rank, `poziom ${lvl}`);
    assert.equal(xp.rankForLevel(10, []), null);
    assert.equal(xp.rankForLevel(1, [{ id: 'late', minLevel: 3 }]), null);
  });

  test('A-Res: wagi 500 / 1 / 10·dni / limit 50 dni', () => {
    const now = at(2026, 6, 1).getTime();
    const day = 86_400_000;
    assert.equal(ares.weightFor(null, now), 500);
    assert.equal(ares.weightFor(now - 3_600_000, now), 1);
    assert.equal(ares.weightFor(now - 23 * 3_600_000, now), 1);
    assert.equal(ares.weightFor(now - day, now), 10);
    assert.equal(ares.weightFor(now - 3 * day, now), 30);
    assert.equal(ares.weightFor(now - 50 * day, now), 500);
    assert.equal(ares.weightFor(now - 400 * day, now), 500);
  });

  test('A-Res: bez powtórzeń, n > liczba elementów daje wszystkie, n = 0 daje pustą listę', () => {
    const now = Date.now();
    const items = Array.from({ length: 5 }, (_, i) => ({ id: i, lastAnsweredAt: null }));
    assert.equal(ares.weightedSample(items, 3, now).length, 3);
    assert.equal(new Set(ares.weightedSample(items, 5, now).map((x) => x.id)).size, 5);
    assert.equal(ares.weightedSample(items, 99, now).length, 5);
    assert.deepEqual(ares.weightedSample(items, 0, now), []);
    assert.deepEqual(ares.weightedSample([], 3, now), []);
  });

  test('A-Res: niewidziane (500) wygrywają z dzisiejszymi (1) w >95% losowań; rng = 0 nie psuje klucza', () => {
    const now = at(2026, 6, 1).getTime();
    const fresh = { id: 'fresh', lastAnsweredAt: null };
    const today = { id: 'today', lastAnsweredAt: now - 60_000 };
    let seed = 12345;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); // LCG, deterministyczny
    let freshFirst = 0;
    const runs = 2000;
    for (let i = 0; i < runs; i++) if (ares.weightedSample([today, fresh], 1, now, rng)[0].id === 'fresh') freshFirst++;
    assert.ok(freshFirst / runs > 0.95, `fresh wygrało ${freshFirst}/${runs}`);
    assert.equal(ares.weightedSample([today, fresh], 2, now, () => 0).length, 2);
  });

  test('Passa dni: efektywna i kolejna wartość', () => {
    const now = at(2026, 6, 10);
    assert.equal(stats.effectiveStreakDays(5, null, now), 0);
    assert.equal(stats.effectiveStreakDays(5, '2026-06-10', now), 5);
    assert.equal(stats.effectiveStreakDays(5, '2026-06-09', now), 5);
    assert.equal(stats.effectiveStreakDays(5, '2026-06-08', now), 0);
    assert.deepEqual(stats.nextStreakDays(5, '2026-06-09', now), { streakDays: 6, increased: true });
    assert.deepEqual(stats.nextStreakDays(5, '2026-06-10', now), { streakDays: 5, increased: false });
    assert.deepEqual(stats.nextStreakDays(5, '2026-06-01', now), { streakDays: 1, increased: true });
    assert.deepEqual(stats.nextStreakDays(0, null, now), { streakDays: 1, increased: true });
  });

  test('Znaczniki modułów: progi 90 / 60 i brak wyniku', () => {
    assert.equal(summary.moduleBadge(100), 'exam_ready');
    assert.equal(summary.moduleBadge(90), 'exam_ready');
    assert.equal(summary.moduleBadge(89), 'almost');
    assert.equal(summary.moduleBadge(60), 'almost');
    assert.equal(summary.moduleBadge(59), 'in_progress');
    assert.equal(summary.moduleBadge(0), 'in_progress');
    assert.equal(summary.moduleBadge(null), 'in_progress');
  });

  test('Bilans SRS: grupowanie i sortowanie, dni < 1 jak jutro', () => {
    assert.deepEqual(summary.srsBalance([]), []);
    assert.deepEqual(summary.srsBalance([8, 1, 1, 3, 8, 20, 0]), [
      { days: 1, count: 3 },
      { days: 3, count: 1 },
      { days: 8, count: 2 },
      { days: 20, count: 1 },
    ]);
  });

  test('Karta dnia: hierarchia stanów i osiągalność każdego stanu', () => {
    const base = { goalCompleted: false, goalDone: 0, goalRemaining: 1, streakDays: 0, dueCount: 0, courseName: null, now: at(2026, 6, 10, 10) };
    assert.equal(coach.coachLog({ ...base, goalCompleted: true, goalRemaining: 0, dueCount: 5, streakDays: 3 }).state, 'goal_complete');
    assert.equal(coach.coachLog({ ...base, streakDays: 3, dueCount: 5, now: at(2026, 6, 10, 19) }).state, 'streak_at_risk');
    assert.equal(coach.coachLog({ ...base, streakDays: 3, dueCount: 5, now: at(2026, 6, 10, 17) }).state, 'review_due');
    assert.equal(coach.coachLog({ ...base, dueCount: 2 }).state, 'review_due');
    assert.equal(coach.coachLog({ ...base, goalDone: 1, goalRemaining: 1, courseName: 'X', streakDays: 2 }).state, 'daily_goal');
    assert.equal(coach.coachLog({ ...base, courseName: 'Kurs', streakDays: 2 }).state, 'resume');
    assert.equal(coach.coachLog({ ...base, streakDays: 2 }).state, 'streak');
    assert.equal(coach.coachLog(base).state, 'general');
    assert.equal(coach.coachLog({ ...base, streakDays: 3, now: at(2026, 6, 10, 19), goalCompleted: true, goalRemaining: 0 }).state, 'goal_complete');
  });

  test('Karta dnia: deterministyczna w ciągu dnia, zmienna między dniami', () => {
    const base = { goalCompleted: false, goalDone: 0, goalRemaining: 1, streakDays: 0, dueCount: 0, courseName: null };
    const a = coach.coachLog({ ...base, now: at(2026, 6, 10, 8) });
    const b = coach.coachLog({ ...base, now: at(2026, 6, 10, 22) });
    assert.deepEqual(a, b);
    const seen = new Set();
    for (let d = 1; d <= 28; d++) {
      const q = coach.coachLog({ ...base, now: at(2026, 6, d) }).dayHash % 8;
      seen.add(q);
    }
    assert.ok(seen.size >= 5, `za mało różnych sentencji: ${seen.size}`);
    assert.equal(coach.hashDate('2026-06-10'), coach.hashDate('2026-06-10'));
    assert.equal(coach.coachLog({ ...base, now: at(2026, 6, 10) }).situation, 'greet');
    const done = { ...base, goalCompleted: true, goalRemaining: 0 };
    const variants = new Set(Array.from({ length: 28 }, (_, d) => coach.coachLog({ ...done, now: at(2026, 6, d + 1) }).situation));
    assert.deepEqual([...variants].sort(), ['goal_complete', 'goal_complete_alt']);
  });

  const terms = [
    { id: 'page', term: 'page', definition: 'k' },
    { id: 'read', term: 'read', definition: 's' },
    { id: 'cat', term: 'cat', definition: 'b' },
    { id: 'color-chart', term: 'color chart', definition: 'cd' },
    { id: 'uk', term: 'on-page text', definition: 'uk' },
  ];
  const matcher = glossary.buildMatcher(terms);
  const segs = (text, suppress = [], revealed = true) => glossary.segmentGlossaryText(text, matcher, suppress, revealed);
  const termsIn = (s) => s.filter((x) => x.termId).map((x) => `${x.termId}:${x.text}`);

  test('Słownik: wielkość liter, liczba mnoga, granice słów, odtworzenie tekstu', () => {
    const s = segs('The Page and the reads; catalog, reading, cats.');
    assert.deepEqual(termsIn(s), ['page:Page', 'read:reads', 'cat:cats']);
    assert.equal(s.map((x) => x.text).join(''), 'The Page and the reads; catalog, reading, cats.');
  });

  test('Słownik: dłuższa fraza wygrywa z krótszą i myślnik w terminie', () => {
    const s = segs('Mind the on-page text and the page at the color chart.');
    assert.deepEqual(termsIn(s), ['uk:on-page text', 'page:page', 'color-chart:color chart']);
  });

  test('Słownik: terminy z listy „suppress” ukryte do sprawdzenia odpowiedzi', () => {
    assert.deepEqual(termsIn(segs('The page and the cat', ['page'], false)), ['cat:cat']);
    assert.deepEqual(termsIn(segs('The page and the cat', ['page'], true)), ['page:page', 'cat:cat']);
  });

  test('Słownik: pusty słownik / pusty tekst / brak dopasowań', () => {
    assert.deepEqual(glossary.segmentGlossaryText('abc', glossary.buildMatcher([]), [], true), [{ text: 'abc', termId: null }]);
    assert.deepEqual(segs(''), [{ text: '', termId: null }]);
    assert.deepEqual(segs('nothing here'), [{ text: 'nothing here', termId: null }]);
  });

  const termsPl = [
    { id: 'las', term: 'las', aliases: ['lesie', 'lasem', 'lasy', 'lasu', ' ', ''], definition: 'h' },
    { id: 'sklep', term: 'sklep', definition: 's' },
    { id: 'sklep-nuc', term: 'sklep otwarty całą dobę', aliases: ['sklepu otwartego całą dobę'], definition: 'n' },
    { id: 'zolw', term: 'żółw', aliases: ['żółwia'], definition: 'z' },
    { id: 'laka', term: 'łąka', definition: 'l' },
  ];
  const matcherPl = glossary.buildMatcher(termsPl, 'pl');
  const segsPl = (text) => termsIn(glossary.segmentGlossaryText(text, matcherPl, [], true));

  test('Słownik PL: aliasy (formy odmienione) dają ten sam termin', () => {
    assert.deepEqual(segsPl('W lesie rośnie las. Lasem.'), ['las:lesie', 'las:las', 'las:Lasem']);
    assert.deepEqual(segsPl('Idź do sklepu otwartego całą dobę.'), ['sklep-nuc:sklepu otwartego całą dobę']);
  });

  test('Słownik PL: bez angielskiej liczby mnogiej; EN nadal ją ma', () => {
    assert.deepEqual(segsPl('lass i lases'), []);
    assert.deepEqual(segsPl('las'), ['las:las']);
    assert.deepEqual(termsIn(glossary.segmentGlossaryText('two pages', glossary.buildMatcher(terms, 'en'), [], true)), ['page:pages']);
    assert.deepEqual(termsIn(glossary.segmentGlossaryText('two pages', glossary.buildMatcher(terms), [], true)), ['page:pages']);
    assert.deepEqual(termsIn(glossary.segmentGlossaryText('two pages', glossary.buildMatcher(terms, 'pl'), [], true)), []);
  });

  test('Słownik PL: najdłuższa fraza wygrywa', () => {
    assert.deepEqual(segsPl('Sklep otwarty całą dobę i zwykły sklep.'), [
      'sklep-nuc:Sklep otwarty całą dobę', 'sklep:sklep',
    ]);
  });

  test('Słownik PL: polskie znaki na granicach słów', () => {
    assert.deepEqual(segsPl('żółtawy, żółty, łąkami'), []);
    assert.deepEqual(segsPl('Żółw i żółwia; (łąka).'), ['zolw:Żółw', 'zolw:żółwia', 'laka:łąka']);
    assert.deepEqual(segsPl('przyżółw nadłąka'), []);
  });

  test('Egzamin: kwoty — min. 1 na moduł, suma = total, proporcjonalnie, limit puli', () => {
    const q = exam.allocateQuotas([100, 50, 10, 1, 0], 75);
    assert.equal(q.reduce((a, b) => a + b, 0), 75);
    assert.ok(q[0] > q[1] && q[1] > q[2] && q[3] === 1 && q[4] === 0);
    assert.deepEqual(exam.allocateQuotas([2, 3], 75), [2, 3]);
    assert.deepEqual(exam.allocateQuotas([5, 5], 0), [0, 0]);
    const many = exam.allocateQuotas(Array(58).fill(50), 75);
    assert.equal(many.reduce((a, b) => a + b, 0), 75);
    assert.ok(many.every((n) => n >= 1));
  });

  test('Egzamin: losowanie obejmuje każdy moduł, bez duplikatów (M:N) i uzupełnia braki', () => {
    const mods = Array.from({ length: 12 }, (_, m) => ({ moduleId: `m${m}`, ids: Array.from({ length: 40 }, (_, i) => `q${m}-${i}`) }));
    mods[1].ids = mods[0].ids.slice(0, 30); // moduł 1 w całości powielony z modułu 0
    for (let run = 0; run < 50; run++) {
      const picks = exam.pickExam(mods, 75);
      assert.equal(picks.length, 75);
      assert.equal(new Set(picks.map((p) => p.questionId)).size, 75);
      assert.ok(mods.every((m) => picks.some((p) => p.moduleId === m.moduleId) || m.moduleId === 'm1'));
    }
    assert.equal(exam.pickExam([], 75).length, 0);
    assert.equal(exam.pickExam([{ moduleId: 'a', ids: ['x', 'x', 'y'] }], 75).length, 2);
  });

  test('Egzamin: próg zaliczenia z konfiguracji kursu (85% i inne)', () => {
    assert.equal(exam.examPassed(64, 75, 85), true); // 85,33%
    assert.equal(exam.examPassed(63, 75, 85), false); // 84%
    assert.equal(exam.examPassed(0, 0, 85), false);
    assert.equal(exam.examPassed(2, 3, 50), true);
    assert.equal(exam.examPassed(1, 3, 50), false);
    assert.equal('EXAM' in exam, false, 'parametry egzaminu są w bazie, nie w kodzie');
  });

  test('Egzamin: dobór puli przy małej konfiguracji (10 pytań, 3 moduły)', () => {
    const mods = [
      { moduleId: 'a', ids: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'] },
      { moduleId: 'b', ids: ['b1', 'b2', 'b3'] },
      { moduleId: 'c', ids: ['c1'] },
    ];
    const picks = exam.pickExam(mods, 10);
    assert.equal(picks.length, 10);
    assert.equal(new Set(picks.map((p) => p.questionId)).size, 10);
    for (const m of mods) assert.ok(picks.some((p) => p.moduleId === m.moduleId), `moduł ${m.moduleId} bez pytania`);
    assert.equal(exam.pickExam(mods, 3).length, 3);
  });

  test('Options: shuffle keeps IDs, correctness and source immutable', () => {
    const options = [{ id: 'a', correct: true }, { id: 'b', correct: false }, { id: 'c', correct: false }];
    const result = shuffleOptions(options, () => 0);
    assert.deepEqual(options.map((o) => o.id), ['a', 'b', 'c']);
    assert.deepEqual(result.map((o) => o.id), ['b', 'c', 'a']);
    assert.equal(result.find((o) => o.correct).id, 'a');
    assert.deepEqual(shuffleOptions([]), []);
    assert.deepEqual(shuffleOptions([options[0]]), [options[0]]);
  });

  test('Reveal: lessons/reviews only, correct option IDs without mutation', () => {
    const options = [{ id: 'a', correct: true }, { id: 'b', correct: false }, { id: 'c', correct: true }];
    assert.equal(canRevealAnswer('lesson'), true);
    assert.equal(canRevealAnswer('review'), true);
    assert.equal(canRevealAnswer('challenge'), false);
    assert.equal(canRevealAnswer('exam'), false);
    assert.deepEqual(revealedOptionIds('lesson', options), ['a', 'c']);
    assert.deepEqual(revealedOptionIds('review', options), ['a', 'c']);
    assert.throws(() => revealedOptionIds('challenge', options));
    assert.throws(() => revealedOptionIds('exam', options));
    assert.equal(options[1].correct, false);
  });

  console.log(`\n${passed} testów OK`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
