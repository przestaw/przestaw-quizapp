import { NativeModules } from 'react-native';
import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { ANKI_DB, saveDeck, type Deck } from '../db/anki';
import { getSettings } from '../lib/settings';
import { bump } from '../user/events';

const reader: { read(uri: string): Promise<Deck> } | undefined = NativeModules.AnkiImport;
export const canImportAnki = !!reader;

export async function importAnki() {
  if (!reader) throw Error('AnkiImport not installed');
  const file = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  if (file.canceled) return null;
  const deck = await reader.read(file.result.uri);
  const db = await SQLite.openDatabaseAsync(ANKI_DB);
  try {
    const id = await saveDeck(db, deck, getSettings().lang);
    bump();
    return { id, title: deck.title, count: deck.cards.length };
  } finally {
    await db.closeAsync();
  }
}
