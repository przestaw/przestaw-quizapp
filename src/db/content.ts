import * as SQLite from 'expo-sqlite';
import { CONTENT_VERSION } from './contentVersion';

const DB_NAME = 'content.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function installedVersion(db: SQLite.SQLiteDatabase): Promise<string | null> {
  try {
    const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'content_version'");
    return row?.value ?? null;
  } catch {
    return null; // pusta lub uszkodzona baza
  }
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  let db = await SQLite.openDatabaseAsync(DB_NAME);
  if ((await installedVersion(db)) === CONTENT_VERSION) return db;

  // Baza treści jest tylko do odczytu, więc przy zmianie wersji podmieniamy ją w całości.
  await db.closeAsync();
  await SQLite.importDatabaseFromAssetAsync(DB_NAME, {
    assetId: require('../../assets/db/content.db'),
    forceOverwrite: true,
  });
  db = await SQLite.openDatabaseAsync(DB_NAME);
  const v = await installedVersion(db);
  if (v !== CONTENT_VERSION) throw new Error(`Nieoczekiwana wersja treści: ${v} (oczekiwano ${CONTENT_VERSION})`);
  return db;
}

export function getContentDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}
