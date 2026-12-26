import * as SQLite from 'expo-sqlite';
import type { Answers } from '../surveys/types';

// Odpowiedzi z ankiet w osobnej bazie: dane o zdrowiu można wykluczyć z kopii zapasowej bez postępów nauki z user.db.
// Klient z ankietami wyklucza ten plik w app/src/main/res/xml (doc/ANKIETY.md).
const DB_NAME = 'surveys.db';
const SCHEMA_VERSION = 3;

const SCHEMA_SQL = `
CREATE TABLE survey_sessions (
  id         TEXT PRIMARY KEY NOT NULL,
  survey_id  TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  answers    TEXT NOT NULL
);
CREATE INDEX idx_survey_sessions_survey ON survey_sessions(survey_id);
PRAGMA user_version = 1;
`;

export type Review = {
  pages: number[];
  notes: Record<string,string>;
  images?: {page:number; uri:string; crops:Record<string,string>}[];
};
export type SurveySession = { id: string; surveyId: string; createdAt: string; updatedAt: string; answers: Answers; ready: boolean; review: Review | null; lastSectionId?: string | null };
type Row = { id: string; survey_id: string; created_at: string; updated_at: string; answers: string; ready: number; review: string | null; last_section_id: string | null };

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  let version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version;
  if (version === 0 || version === 1) {
    await db.withTransactionAsync(async () => {
      if (version === 0) await db.execAsync(SCHEMA_SQL);
      await db.execAsync(`
        ALTER TABLE survey_sessions ADD COLUMN ready INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE survey_sessions ADD COLUMN review TEXT;
        CREATE TABLE survey_formats(id TEXT PRIMARY KEY NOT NULL, definition TEXT NOT NULL);
        PRAGMA user_version = 2;
      `);
    });
    version = 2;
  }
  if (version === 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE survey_sessions ADD COLUMN last_section_id TEXT;
        PRAGMA user_version = 3;
      `);
    });
  } else if (version !== SCHEMA_VERSION) throw new Error(`surveys.db: unsupported version ${version}`);
  return db;
}

function getDb() {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

// Operacje idą po kolei, więc starszy zapis nie nadpisze nowszego, a odczyt widzi ostatnią odpowiedź.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(fn: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  const run = queue.then(async () => fn(await getDb()));
  queue = run.catch(() => {});
  return run;
}

const fromRow = (r: Row): SurveySession => ({ id: r.id, surveyId: r.survey_id, createdAt: r.created_at, updatedAt: r.updated_at, answers: JSON.parse(r.answers), ready: !!r.ready, review: r.review ? JSON.parse(r.review) : null, lastSectionId: r.last_section_id });

export const listFormats = () => enqueue(async db =>
  (await db.getAllAsync<{definition:string}>('SELECT definition FROM survey_formats')).map(r => JSON.parse(r.definition) as unknown));
export const storeFormat = (id:string, definition:unknown) =>
  enqueue(db => db.runAsync('INSERT INTO survey_formats VALUES (?,?)', id, JSON.stringify(definition)));

export const storeDrafts = (surveyId:string, drafts:{id:string; answers:Answers; review:Review|null}[]) =>
  enqueue(db => db.withTransactionAsync(async () => {
    const now = new Date().toISOString();
    for (const d of drafts) await db.runAsync(
      'INSERT INTO survey_sessions(id,survey_id,created_at,updated_at,answers,ready,review) VALUES (?,?,?,?,?,0,?)',
      d.id,surveyId,now,now,JSON.stringify(d.answers),d.review && JSON.stringify(d.review));
  }));

/** Wszystkie ankiety, od najnowszej. */
export const getSurveySessions = () =>
  enqueue(async (db) => (await db.getAllAsync<Row>('SELECT * FROM survey_sessions ORDER BY created_at DESC')).map(fromRow));

export const getSurveySession = (id: string) =>
  enqueue(async (db) => {
    const row = await db.getFirstAsync<Row>('SELECT * FROM survey_sessions WHERE id = ?', id);
    return row ? fromRow(row) : null;
  });

export async function createSurveySession(surveyId: string, answers: Answers): Promise<string> {
  const now = new Date().toISOString();
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await enqueue((db) =>
    db.runAsync('INSERT INTO survey_sessions (id, survey_id, created_at, updated_at, answers) VALUES (?, ?, ?, ?, ?)', id, surveyId, now, now, JSON.stringify(answers)),
  );
  return id;
}

export const saveSurveyAnswers = (id: string, answers: Answers, ready = true, lastSectionId: string | null = null) =>
  enqueue(async (db) => {
    const r = await db.runAsync(
      `UPDATE survey_sessions SET answers = ?, updated_at = ?, ready = ?,
       last_section_id = COALESCE(?, last_section_id) WHERE id = ?`,
      JSON.stringify(answers), new Date().toISOString(), ready ? 1 : 0, lastSectionId, id,
    );
    if (r.changes === 0) throw new Error(`surveys.db: brak ankiety ${id}`);
  });

export const deleteSurveySession = (id: string) => enqueue((db) => db.runAsync('DELETE FROM survey_sessions WHERE id = ?', id));
