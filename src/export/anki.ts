// Talia Anki (.apkg) z pytań quizu: notatki, kolekcja w klasycznym schemacie 11 i paczka ZIP. Bez zależności od Expo
// (baza SQLite powstaje po stronie wywołującego z `ANKI_SCHEMA` i `AnkiCollection.inserts`), testowane w Node.
import type { Question } from '../db/types';
import { buildZip, utf8, type ZipEntry } from './zip';

/** Pytanie w zakresie potrzebnym do notatki. */
export type AnkiQuestion = Pick<Question, 'id' | 'text' | 'imageId' | 'imageAlt' | 'explanation' | 'explanationImages'> & {
  options: Pick<Question['options'][number], 'text' | 'imageId' | 'imageAlt' | 'correct'>[];
};
export type AnkiNote = { guid: string; front: string; back: string; tags: string[] };
export type AnkiMedia = { name: string; data: Uint8Array };
export type AnkiInsert = { sql: string; rows: (string | number)[][] };
export type AnkiCollection = { inserts: AnkiInsert[]; noteCount: number };

/** SHA-1 jako 40 znaków hex (Anki liczy z niego sumę kontrolną pola sortowania). */
export function sha1Hex(data: Uint8Array): string {
  const len = data.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const m = new Uint8Array(total);
  m.set(data);
  m[len] = 0x80;
  const v = new DataView(m.buffer);
  v.setUint32(total - 8, Math.floor(len / 0x20000000), false);
  v.setUint32(total - 4, (len * 8) >>> 0, false);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getUint32(off + i * 4, false);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return [h0, h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

const hash32 = (text: string) => parseInt(sha1Hex(utf8(text)).slice(0, 8), 16);

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textHtml = (s: string) => escapeHtml(s).replace(/\r?\n/g, '<br>');

/** Tekst pola bez HTML, jak `sfld` w Anki: grafiki zostają jako nazwy plików. */
export function stripHtml(html: string): string {
  return html
    .replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, ' $1 ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

/** Nazwa pliku grafiki z content.db w kolekcji Anki. */
export const mediaName = (imageId: number, mime: string) => `quiz-img-${imageId}.${EXT[mime] ?? 'bin'}`;

/** Id grafik użytych w notatkach pytań (pytanie, opcje poprawne, wyjaśnienie), bez powtórzeń. */
export function noteImageIds(questions: AnkiQuestion[]): number[] {
  const ids = questions.flatMap((q) => [
    q.imageId,
    ...q.options.filter((o) => o.correct).map((o) => o.imageId),
    ...q.explanationImages.map((e) => e.imageId),
  ]);
  return [...new Set(ids.filter((id): id is number => id != null))];
}

/**
 * Notatka Basic: przód = treść pytania i grafika, tył = poprawne odpowiedzi i wyjaśnienie z grafikami.
 * `media(id)` zwraca nazwę pliku grafiki albo null, gdy grafiki nie ma w bazie.
 */
export function ankiNote(q: AnkiQuestion, media: (imageId: number) => string | null, tags: string[] = []): AnkiNote {
  const img = (id: number | null, alt: string | null) => {
    const name = id == null ? null : media(id);
    return name ? `<img src="${escapeHtml(name)}" alt="${escapeHtml(alt ?? '')}">` : '';
  };
  const qImg = img(q.imageId, q.imageAlt);
  const front = textHtml(q.text) + (qImg ? `<br>${qImg}` : '');
  const correct = q.options
    .filter((o) => o.correct)
    .map((o) => `<li>${[o.text ? textHtml(o.text) : '', img(o.imageId, o.imageAlt)].filter(Boolean).join('<br>')}</li>`);
  const explanation = [
    q.explanation ? textHtml(q.explanation) : '',
    ...q.explanationImages.map((e) => {
      const tag = img(e.imageId, e.alt);
      return tag && e.caption ? `${tag}<br>${textHtml(e.caption)}` : tag;
    }),
  ].filter(Boolean);
  const back = `<ul>${correct.join('')}</ul>` + (explanation.length ? `<hr>${explanation.join('<br>')}` : '');
  return { guid: sha1Hex(utf8(`quizapp-question:${q.id}`)).slice(0, 16), front, back, tags };
}

/** Tabele kolekcji Anki w schemacie 11 (format `collection.anki2`). */
export const ANKI_SCHEMA = `
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null,
  dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null,
  dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null,
  tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null,
  usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null,
  factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null,
  odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null,
  lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn ON notes (usn);
CREATE INDEX ix_cards_usn ON cards (usn);
CREATE INDEX ix_revlog_usn ON revlog (usn);
CREATE INDEX ix_cards_nid ON cards (nid);
CREATE INDEX ix_cards_sched ON cards (did, queue, due);
CREATE INDEX ix_revlog_cid ON revlog (cid);
CREATE INDEX ix_notes_csum ON notes (csum);
`;

/** Wiersz `col` (model Basic, talia, opcje) oraz notatki i karty nowe, w kolejności podanej listy. */
export function ankiCollection(opts: { deckName: string; deckKey: string; notes: AnkiNote[]; now?: Date }): AnkiCollection {
  const nowMs = (opts.now ?? new Date()).getTime();
  const sec = Math.floor(nowMs / 1000);
  // Stałe id modelu i talii: ponowny import tej samej talii aktualizuje notatki (po guid) zamiast tworzyć kopie.
  const mid = 1_400_000_000_000 + hash32('quizapp-model:basic');
  const did = 1_400_000_000_000 + hash32(`quizapp-deck:${opts.deckKey}`);
  const field = (name: string, ord: number) => ({ name, ord, sticky: false, rtl: false, font: 'Arial', size: 20, media: [] });
  const model = {
    id: mid, name: 'QuizApp Basic', type: 0, mod: sec, usn: -1, sortf: 0, did, tags: [], vers: [],
    flds: [field('Front', 0), field('Back', 1)],
    tmpls: [{ name: 'Card 1', ord: 0, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}', did: null, bqfmt: '', bafmt: '' }],
    css: '.card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; }\nimg { max-width: 100%; }',
    latexPre: '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n',
    latexPost: '\\end{document}', latexsvg: false,
    req: [[0, 'any', [0]]],
  };
  const deck = (id: number, name: string) => ({
    id, name, mod: sec, usn: -1, desc: '', dyn: 0, conf: 1, collapsed: false, browserCollapsed: false,
    extendNew: 10, extendRev: 50, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0],
  });
  const dconf = {
    id: 1, name: 'Default', mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false,
    new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20, separate: true },
    lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
    rev: { bury: false, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200, hardFactor: 1.2 },
  };
  const conf = {
    activeDecks: [did], curDeck: did, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true,
    curModel: mid, nextPos: opts.notes.length + 1, sortType: 'noteFld', sortBackwards: false, addToCur: true,
  };
  const col = [1, sec, nowMs, nowMs, 11, 0, 0, 0, JSON.stringify(conf), JSON.stringify({ [mid]: model }),
    JSON.stringify({ 1: deck(1, 'Default'), [did]: deck(did, opts.deckName) }), JSON.stringify({ 1: dconf }), '{}'];
  const notes = opts.notes.map((n, i) => {
    const sfld = stripHtml(n.front);
    const csum = parseInt(sha1Hex(utf8(sfld)).slice(0, 8), 16);
    const tags = n.tags.length ? ` ${n.tags.map((t) => t.replace(/\s+/g, '_')).join(' ')} ` : '';
    return [nowMs + i, n.guid, mid, sec, -1, tags, `${n.front}\x1f${n.back}`, sfld, csum, 0, ''];
  });
  const cards = opts.notes.map((_, i) => [nowMs + i, nowMs + i, did, 0, sec, -1, 0, 0, i + 1, 0, 0, 0, 0, 0, 0, 0, 0, '']);
  return {
    noteCount: notes.length,
    inserts: [
      { sql: 'INSERT INTO col VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', rows: [col] },
      { sql: 'INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)', rows: notes },
      { sql: 'INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', rows: cards },
    ],
  };
}

/** Paczka .apkg: `collection.anki2`, mapa `media` {"0": "nazwa"} i pliki grafik pod numerami. */
export function buildApkg(collection: Uint8Array, media: AnkiMedia[], when?: Date): Uint8Array {
  const map: Record<string, string> = {};
  const files: ZipEntry[] = media.map((m, i) => {
    map[String(i)] = m.name;
    return { name: String(i), data: m.data };
  });
  return buildZip([{ name: 'collection.anki2', data: collection }, { name: 'media', data: utf8(JSON.stringify(map)) }, ...files], when);
}
