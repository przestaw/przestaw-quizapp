// Use the actual QuizApp APKG exporter for the Android round trip, not a hand-written HTML imitation.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { ankiNote, ankiCollection, ANKI_SCHEMA, buildApkg } = require('../../src/export/anki');
const [, , dir, run] = process.argv;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
for (const media of [false, true]) {
  const notes = ['Parzyste?', 'Nieparzyste?'].map((text, i) => ankiNote({
    id: `${run}-${i}`, text, explanation: 'Sprawdź resztę z dzielenia.',
    explanationImages: media && i === 1 ? [{ imageId: 1 }] : [],
    options: ['1', '2', '3', '4'].map((value) => ({ text: value, correct: Number(value) % 2 === i })),
  }, () => 'point.png'));
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(ANKI_SCHEMA);
    const col = ankiCollection({ deckName: `QuizApp ${run}`, deckKey: run, notes });
    for (const { sql, rows } of col.inserts) for (const row of rows) db.prepare(sql).run(...row);
    fs.writeFileSync(path.join(dir, media ? 'back-image.apkg' : 'multi.apkg'),
      buildApkg(db.serialize(), media ? [{ name: 'point.png', data: png }] : []), { flag: 'wx' });
  } finally { db.close(); }
}
