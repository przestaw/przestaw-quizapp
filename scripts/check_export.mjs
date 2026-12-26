// Eksport: ZIP (STORED, CRC-32), SHA-1, talia Anki .apkg (kolekcja w schemacie 11) i pliki zapisanych egzaminów.
// Uruchomienie: npm run check:export  (kompiluje src/export/*.ts do katalogu roboczego w scripts/ i sprawdza wynik
// niezależnym parserem ZIP, zlib.crc32, node:crypto i node:sqlite).
import assert from 'node:assert/strict';
import ts from 'typescript';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { join, resolve } from 'node:path';
import { crc32 as zlibCrc32 } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const out = mkdtempSync(join(root, 'scripts', '.export-'));
let passed = 0;
let failed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.error('  BŁĄD  ' + name + '\n        ' + String(e?.stack ?? e).split('\n').join('\n        '));
  }
};

/** Niezależny odczyt ZIP: rekord końcowy → katalog centralny → nagłówki lokalne; sprawdza zgodność obu nagłówków. */
function readZip(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const eocd = buf.length - 22;
  assert.equal(v.getUint32(eocd, true), 0x06054b50, 'brak rekordu końcowego');
  const count = v.getUint16(eocd + 10, true);
  const cdSize = v.getUint32(eocd + 12, true);
  let p = v.getUint32(eocd + 16, true);
  assert.equal(p + cdSize, eocd, 'katalog centralny kończy się przed rekordem końcowym');
  const entries = [];
  for (let i = 0; i < count; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50, 'nagłówek katalogu centralnego');
    const method = v.getUint16(p + 10, true);
    const crc = v.getUint32(p + 16, true);
    const csize = v.getUint32(p + 20, true);
    const usize = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const extra = v.getUint16(p + 30, true);
    const comment = v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    assert.equal(v.getUint32(offset, true), 0x04034b50, `nagłówek lokalny ${name}`);
    assert.equal(v.getUint16(offset + 8, true), method);
    assert.equal(v.getUint32(offset + 14, true), crc);
    assert.equal(v.getUint32(offset + 18, true), csize);
    const localName = v.getUint16(offset + 26, true);
    const localExtra = v.getUint16(offset + 28, true);
    assert.equal(new TextDecoder().decode(buf.subarray(offset + 30, offset + 30 + localName)), name);
    assert.equal(method, 0, 'metoda STORED');
    assert.equal(csize, usize);
    const data = buf.subarray(offset + 30 + localName + localExtra, offset + 30 + localName + localExtra + csize);
    assert.equal(zlibCrc32(data), crc, `CRC ${name}`);
    entries.push({ name, data });
  }
  return entries;
}

try {
  const { paths } = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8')).compilerOptions;
  const options = ts.parseJsonConfigFileContent({
    files: ['anki', 'zip', 'exams'].map((f) => join(root, 'src', 'export', `${f}.ts`)),
    compilerOptions: { outDir: out, rootDir: join(root, 'src'), module: 'commonjs', target: 'es2020', strict: true, skipLibCheck: true, noEmitOnError: true, paths },
  }, ts.sys, root);
  const program = ts.createProgram(options.fileNames, options.options);
  const diagnostics = [...options.errors, ...program.emit().diagnostics];
  if (diagnostics.length) throw new Error(ts.formatDiagnostics(diagnostics, ts.createCompilerHost(options.options)));
  const zip = require(join(out, 'export', 'zip.js'));
  const anki = require(join(out, 'export', 'anki.js'));
  const exams = require(join(out, 'export', 'exams.js'));

  await test('CRC-32: wektor wzorcowy i zgodność z zlib', () => {
    assert.equal(zip.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
    const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7919) & 0xff);
    assert.equal(zip.crc32(bytes), zlibCrc32(bytes));
    assert.equal(zip.crc32(new Uint8Array()), 0);
  });

  await test('SHA-1: zgodność z node:crypto na granicach bloku', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 1000]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 0xff);
      assert.equal(anki.sha1Hex(bytes), createHash('sha1').update(bytes).digest('hex'), `długość ${n}`);
    }
    assert.equal(anki.sha1Hex(new TextEncoder().encode('zażółć')), createHash('sha1').update('zażółć').digest('hex'));
  });

  await test('ZIP: puste archiwum i nazwy UTF-8', () => {
    assert.deepEqual(readZip(zip.buildZip([])), []);
    const [e] = readZip(zip.buildZip([{ name: 'ąę/plik.txt', data: new TextEncoder().encode('x') }]));
    assert.equal(e.name, 'ąę/plik.txt');
  });

  await test('Anki: .apkg z kolekcją schematu 11, notatkami, kartami i grafikami', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 9, 9]);
    const images = new Map([[7, { mime: 'image/png', data: png }], [8, { mime: 'image/jpeg', data: jpg }]]);
    const questions = [
      { id: 'q-1', text: 'Co to jest <b>?\nDruga linia', imageId: 7, imageAlt: 'rys', explanation: null, explanationImages: [],
        options: [{ text: 'tak & nie', imageId: null, imageAlt: null, correct: true }, { text: 'nie', imageId: null, imageAlt: null, correct: false }] },
      { id: 'q-2', text: 'Wybierz obrazek', imageId: null, imageAlt: null, explanation: 'Bo tak.',
        explanationImages: [{ imageId: 7, caption: 'podpis', alt: null }, { imageId: 99, caption: null, alt: null }],
        options: [{ text: null, imageId: 8, imageAlt: 'B', correct: true }, { text: 'A', imageId: null, imageAlt: null, correct: true }, { text: 'C', imageId: 7, imageAlt: null, correct: false }] },
      { id: 'q-3', text: 'Bez grafiki', imageId: null, imageAlt: null, explanation: null, explanationImages: [],
        options: [{ text: 'x', imageId: null, imageAlt: null, correct: true }] },
    ];
    // 99 nie ma w bazie, a grafika 7 przy błędnej opcji C nie trafia do tyłu karty — tylko 7 (pytanie, wyjaśnienie) i 8.
    const ids = anki.noteImageIds(questions);
    assert.deepEqual(ids, [7, 8, 99]);
    const media = ids.filter((id) => images.has(id)).map((id) => ({ id, name: anki.mediaName(id, images.get(id).mime), data: images.get(id).data }));
    const names = new Map(media.map((m) => [m.id, m.name]));
    const notes = questions.map((q) => anki.ankiNote(q, (id) => names.get(id) ?? null, ['kurs-a', 'all']));
    assert.equal(notes[0].front, 'Co to jest &lt;b&gt;?<br>Druga linia<br><img src="quiz-img-7.png" alt="rys">');
    assert.equal(notes[0].back, '<ul><li>tak &amp; nie</li></ul>');
    assert.equal(notes[1].back, '<ul><li><img src="quiz-img-8.jpg" alt="B"></li><li>A</li></ul><hr>Bo tak.<br><img src="quiz-img-7.png" alt=""><br>podpis');
    assert.notEqual(notes[0].guid, notes[1].guid);
    assert.equal(anki.ankiNote(questions[0], () => null).guid, notes[0].guid, 'guid zależy tylko od id pytania');

    const col = anki.ankiCollection({ deckName: 'Kurs A', deckKey: 'kurs-a', notes, now: new Date(1_800_000_000_000) });
    const file = join(out, 'collection.anki2');
    const db = new DatabaseSync(file);
    db.exec(anki.ANKI_SCHEMA);
    for (const insert of col.inserts) {
      const st = db.prepare(insert.sql);
      for (const row of insert.rows) st.run(...row);
    }
    db.close();
    const apkg = anki.buildApkg(new Uint8Array(readFileSync(file)), media.map(({ name, data }) => ({ name, data })));

    const entries = readZip(apkg);
    assert.deepEqual(entries.map((e) => e.name), ['collection.anki2', 'media', '0', '1']);
    const map = JSON.parse(new TextDecoder().decode(entries[1].data));
    assert.deepEqual(map, { 0: 'quiz-img-7.png', 1: 'quiz-img-8.jpg' });
    assert.deepEqual(entries[2].data, png);
    assert.deepEqual(entries[3].data, jpg);

    const extracted = join(out, 'extracted.anki2');
    writeFileSync(extracted, entries[0].data);
    const c = new DatabaseSync(extracted, { readOnly: true });
    assert.equal(c.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 3);
    assert.equal(c.prepare('SELECT COUNT(*) AS n FROM cards').get().n, 3);
    assert.equal(c.prepare('SELECT COUNT(*) AS n FROM cards c JOIN notes n ON n.id = c.nid').get().n, 3);
    for (const t of ['revlog', 'graves']) assert.equal(c.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0);
    const row = c.prepare('SELECT ver, models, decks, dconf, conf FROM col').get();
    assert.equal(row.ver, 11);
    const models = Object.values(JSON.parse(row.models));
    assert.equal(models.length, 1);
    assert.deepEqual(models[0].flds.map((f) => f.name), ['Front', 'Back']);
    assert.equal(models[0].tmpls[0].qfmt, '{{Front}}');
    const decks = JSON.parse(row.decks);
    const deck = Object.values(decks).find((d) => d.name === 'Kurs A');
    assert.ok(deck && decks['1'], 'talia Default i talia kursu');
    assert.ok(JSON.parse(row.dconf)['1']);
    assert.equal(JSON.parse(row.conf).curModel, models[0].id);
    const cards = c.prepare('SELECT did, ord, type, queue, due FROM cards ORDER BY due').all();
    assert.deepEqual(cards.map((x) => [x.did, x.ord, x.type, x.queue, x.due]), [1, 2, 3].map((due) => [deck.id, 0, 0, 0, due]));
    for (const n of c.prepare('SELECT mid, flds, sfld, csum, tags FROM notes').all()) {
      assert.equal(n.mid, models[0].id);
      assert.equal(n.flds.split('\x1f').length, 2);
      assert.equal(n.csum, parseInt(createHash('sha1').update(String(n.sfld)).digest('hex').slice(0, 8), 16));
      assert.equal(n.tags, ' kurs-a all ');
    }
    assert.equal(c.prepare("SELECT sfld FROM notes WHERE guid = ?").get(notes[0].guid).sfld, 'Co to jest <b>? Druga linia quiz-img-7.png');
    c.close();
  });

  await test('Egzaminy: JSONL i CSV z kolejnością opcji, wyborem, poprawnymi i pominiętymi', () => {
    const records = [{
      attemptId: 5, courseId: 'kurs-a', contentVersion: 'v1', startedAt: Date.UTC(2026, 0, 2, 10), finishedAt: Date.UTC(2026, 0, 2, 10, 30),
      questionOrder: ['q1', 'q2'], skipped: ['q2'], score: 1, total: 2,
      questions: [
        { id: 'q1', moduleId: 'm1', options: ['b', 'a'], selected: ['a'], correct: ['a'] },
        { id: 'q2', moduleId: null, options: ['c', 'd'], selected: [], correct: ['c'] },
      ],
    }];
    const [line] = exams.examsJsonl(records).trimEnd().split('\n').map((l) => JSON.parse(l));
    assert.equal(line.format, 'quizapp-exam');
    assert.equal(line.startedAt, '2026-01-02T10:00:00.000Z');
    assert.deepEqual(line.questions.map((q) => q.isCorrect), [true, false]);
    assert.deepEqual(line.skipped, ['q2']);
    const rows = exams.examsCsv(records).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
    assert.equal(rows.length, 3);
    assert.equal(rows[1], '"5";"kurs-a";"v1";"2026-01-02T10:00:00.000Z";"2026-01-02T10:30:00.000Z";"1";"2";"1";"q1";"m1";"b|a";"a";"a";"0";"1"');
    assert.equal(rows[2], '"5";"kurs-a";"v1";"2026-01-02T10:00:00.000Z";"2026-01-02T10:30:00.000Z";"1";"2";"2";"q2";"";"c|d";"";"c";"1";"0"');
  });
} finally {
  rmSync(out, { recursive: true, force: true });
}
console.log(`\n${passed} ok, ${failed} błędów`);
process.exit(failed ? 1 : 0);
