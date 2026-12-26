// Zapis eksportów na telefonie: wybór folderu (Android SAF), talia Anki budowana w SQLite w cache, pliki tekstowe.
import { Directory, File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { NativeModules } from 'react-native';
import { tNow } from '../i18n';
import { getImageBytes, type QuestionFilter } from '../learning';
import type { Question } from '../db/types';
import { ANKI_SCHEMA, ankiCollection, ankiNote, buildApkg, mediaName, noteImageIds, type AnkiMedia } from './anki';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Folder wybrany przez użytkownika; null = wybór anulowany (bez błędu i bez plików). */
export async function pickDirectory(): Promise<Directory | null> {
  try {
    return await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(message(e))) return null;
    throw e;
  }
}

const names: { read(uri: string, children: boolean): Promise<string[]> } = NativeModules.ExportNames;

export async function existingNames(dir: Directory) {
  try {
    return new Set((await names.read(dir.uri, true)).map((name) => name.toLowerCase()));
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && e.code === 'EXPORT_INCOMPLETE') {
      throw new Error(tNow('export.incompleteFolder'));
    }
    throw e;
  }
}

export async function writeFile(dir: Directory, name: string, mime: string, content: string | Uint8Array): Promise<string | null> {
  const file = dir.createFile(name, mime);
  file.write(content);
  try {
    const [saved] = await names.read(file.uri, false);
    return saved || null;
  } catch (e) {
    console.warn('ExportNames', e);
    return null;
  }
}

/** Paczka .apkg z pytań: kolekcja SQLite powstaje w cache, potem trafia do ZIP razem z grafikami z content.db. */
export async function ankiPackage(questions: Question[], deck: { name: string; key: string; filter: QuestionFilter }): Promise<{ bytes: Uint8Array; notes: number; media: number }> {
  const media: AnkiMedia[] = [];
  const names = new Map<number, string>();
  for (const id of noteImageIds(questions)) {
    const img = await getImageBytes(id);
    if (!img) continue;
    names.set(id, mediaName(id, img.mime));
    media.push({ name: names.get(id)!, data: img.data });
  }
  const notes = questions.map((q) => ankiNote(q, (id) => names.get(id) ?? null, [deck.key, deck.filter]));
  const collection = ankiCollection({ deckName: deck.name, deckKey: deck.key, notes });

  const dir = new Directory(Paths.cache, 'export');
  dir.create({ intermediates: true, idempotent: true });
  const name = `anki-${Date.now()}.anki2`;
  const db = await SQLite.openDatabaseAsync(name, {}, dir.uri);
  const file = new File(dir, name);
  try {
    try {
      await db.execAsync('PRAGMA journal_mode = DELETE;');
      await db.execAsync(ANKI_SCHEMA);
      await db.withTransactionAsync(async () => {
        for (const insert of collection.inserts) {
          const st = await db.prepareAsync(insert.sql);
          try {
            for (const row of insert.rows) await st.executeAsync(row);
          } finally {
            await st.finalizeAsync();
          }
        }
      });
    } finally {
      await db.closeAsync();
    }
    const bytes = buildApkg(await file.bytes(), media);
    return { bytes, notes: collection.noteCount, media: media.length };
  } finally {
    try {
      if (file.exists) file.delete();
    } catch (e) {
      console.warn(e);
    }
  }
}
