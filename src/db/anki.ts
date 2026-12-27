import type { SQLiteDatabase } from 'expo-sqlite';
import { sha1Hex } from '../export/anki';
import { utf8 } from '../export/zip';

type Card = { key: string; front: string; answers: string[]; explanation?: string; image?: string };
export type Deck = { title: string; cards: Card[]; images: Record<string, { hash: string; mime: string; hex: string }> };
export const ANKI_DB = 'anki.db';

// Only this connection sees the combined views. Replacing the bundled content.db never removes user decks.
export async function attachDecks(db: SQLiteDatabase, path: string) {
  await db.runAsync('ATTACH DATABASE ? AS imported', [path]);
  for (const table of ['courses', 'modules', 'module_questions', 'questions', 'answer_options', 'images']) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS imported.${table} AS SELECT * FROM main.${table} WHERE 0;
      CREATE TEMP VIEW ${table} AS SELECT * FROM main.${table} UNION ALL SELECT * FROM imported.${table};
    `);
  }
  await db.execAsync(`
    CREATE UNIQUE INDEX IF NOT EXISTS imported.course_id ON courses(id);
    CREATE UNIQUE INDEX IF NOT EXISTS imported.question_id ON questions(id);
    CREATE INDEX IF NOT EXISTS imported.module_id ON modules(course_id);
    CREATE INDEX IF NOT EXISTS imported.module_questions_idx ON module_questions(module_id, question_id);
    CREATE INDEX IF NOT EXISTS imported.options_idx ON answer_options(question_id);
    CREATE UNIQUE INDEX IF NOT EXISTS imported.image_id ON images(id);
  `);
}

export async function saveDeck(db: SQLiteDatabase, deck: Deck, lang: string) {
  const { title, cards, images } = deck;
  if (!title.trim() || !cards.length || new Set(cards.map((c) => c.key)).size !== cards.length) throw Error('Invalid deck');
  const id = `anki-${sha1Hex(utf8(JSON.stringify(cards.map((c) => c.key).sort())))}`;
  const moduleId = `${id}-module`;
  const pool = [...new Set(cards.flatMap((card) => card.answers))];
  const byPrompt = new Map<string, Set<string>>();
  for (const c of cards) {
    const key = JSON.stringify([c.front, c.image ?? null]);
    const answers = byPrompt.get(key) ?? new Set<string>();
    for (const answer of c.answers) answers.add(answer);
    byPrompt.set(key, answers);
  }
  await db.withExclusiveTransactionAsync(async (tx) => {
    if (await tx.getFirstAsync('SELECT id FROM courses WHERE id=?', [id])) throw Error('ANKI_DUPLICATE');
    await tx.runAsync(`INSERT INTO courses(id,slug,lang,source_bank,title,kind,exam_questions,exam_minutes,exam_pass_percent)
      VALUES (?,?,?,'anki',?,'quiz',?,?,75)`, [id, id, lang, title, Math.min(30, cards.length), Math.min(30, cards.length)]);
    await tx.runAsync("INSERT INTO modules(id,course_id,title,kind) VALUES (?,?,?,'quiz')", [moduleId, id, title]);
    // Negative IDs keep imported pictures separate from positive bundled image IDs.
    let imageId = (await tx.getFirstAsync<{ n: number }>('SELECT COALESCE(MIN(id),0) AS n FROM images'))!.n;
    const imageIds = new Map<string, number>();
    for (const [name, image] of Object.entries(images)) {
      imageIds.set(name, --imageId);
      await tx.runAsync('INSERT INTO images(id,sha256,mime,bytes,data) VALUES (?,?,?,?,unhex(?))',
        [imageId, image.hash, image.mime, image.hex.length / 2, image.hex]);
    }
    for (const [i, card] of cards.entries()) {
      const picture = card.image ? imageIds.get(card.image) : null;
      if (!card.key || !card.answers.length || card.answers.some((s) => !s.trim()) ||
          new Set(card.answers).size !== card.answers.length || (!card.front.trim() && picture == null) || picture === undefined) {
        throw Error('Incomplete card');
      }
      const qid = `${id}-${sha1Hex(utf8(card.key))}`;
      const samePrompt = byPrompt.get(JSON.stringify([card.front, card.image ?? null]))!;
      const options = [...card.answers];
      for (let j = 1; j <= pool.length && options.length < Math.max(4, card.answers.length + 1); j++) {
        const other = pool[(i + j) % pool.length];
        if (!samePrompt.has(other)) options.push(other);
      }
      if (options.length === card.answers.length) throw Error('ANKI_OPTIONS');
      await tx.runAsync(`INSERT INTO questions(id,text,type,explanation,image_id,status)
        VALUES (?,?,?,?,?,'published')`, [qid, card.front, card.answers.length > 1 ? 'multi' : 'single', card.explanation ?? null, picture]);
      await tx.runAsync('INSERT INTO module_questions(module_id,question_id,position) VALUES (?,?,?)', [moduleId, qid, i]);
      for (const [index, option] of options.entries()) {
        await tx.runAsync('INSERT INTO answer_options(id,question_id,text,is_correct,sort_order) VALUES (?,?,?,?,?)',
          [`${qid}-${index}`, qid, option, index < card.answers.length ? 1 : 0, index]);
      }
    }
  });
  return id;
}
