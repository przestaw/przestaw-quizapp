// Połączenie z bazą treści (content.db, tylko odczyt). Przy niezgodnej wersji baza jest podmieniana kopią z zasobów aplikacji.
import * as SQLite from 'expo-sqlite';
import { NativeModules } from 'react-native';
import { ANKI_DB, attachDecks } from './anki';
import { CONTENT_VERSION } from '@quiz/contentVersion';

/** Wersja treści, z którą zbudowano aplikację (równa `meta.content_version` zainstalowanej bazy). */
export { CONTENT_VERSION };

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

async function installDb(): Promise<SQLite.SQLiteDatabase> {
  // Baza treści jest tylko do odczytu, więc przy zmianie wersji usuwamy ją razem z plikami -wal/-shm i wgrywamy nową.
  try {
    await SQLite.deleteDatabaseAsync(DB_NAME);
  } catch {
    // brak pliku — nic do usunięcia
  }
  await SQLite.importDatabaseFromAssetAsync(DB_NAME, {
    assetId: require('@quiz/assets/db/content.db'),
    forceOverwrite: true,
  });
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  const v = await installedVersion(db);
  if (v !== CONTENT_VERSION) throw new Error(`Nieoczekiwana wersja treści: ${v} (oczekiwano ${CONTENT_VERSION})`);
  return db;
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  let db: SQLite.SQLiteDatabase | null = null;
  try {
    db = await SQLite.openDatabaseAsync(DB_NAME);
    if ((await installedVersion(db)) === CONTENT_VERSION) return db;
  } catch {
    // uszkodzona lub niezgodna baza z poprzedniej wersji — zostanie podmieniona
  }
  try {
    await db?.closeAsync();
  } catch {
    // połączenie już zamknięte
  }
  return installDb();
}

/** Wspólne połączenie z content.db (otwierane raz; po błędzie kolejne wywołanie ponawia próbę). */
export function getContentDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = open().then(async (db) => {
      if (NativeModules.AnkiImport) {
        try {
          await attachDecks(db, `${SQLite.defaultDatabaseDirectory}/${ANKI_DB}`);
        } catch (error) {
          await db.closeAsync();
          throw error;
        }
      }
      return db;
    }).catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}
