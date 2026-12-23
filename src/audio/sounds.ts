import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { getSound } from '../db/repo';
import { CONTENT_VERSION } from '@quiz/contentVersion';

// Odtwarzanie dźwięków TREŚCI z content.db (tabela `sounds`), np. odsłuch na kartach Teorii — niezależne od przełącznika
// dźwięków aplikacji. Bajty z bazy zapisujemy raz do cache (nazwa z wersją treści), odtwarzacz czyta plik.

let player: AudioPlayer | null = null;
let playing: number | null = null;
let modeReady: Promise<void> | null = null;
const listeners = new Set<(id: number | null) => void>();
let subscription: { remove(): void } | null = null;

const EXT: Record<string, string> = { 'audio/wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };

function emit(id: number | null) {
  playing = id;
  listeners.forEach((l) => l(id));
}

/** Ścieżka pliku dźwięku w cache (zapis przy pierwszym użyciu); null = brak dźwięku w bazie. */
async function soundUri(id: number): Promise<string | null> {
  const sound = await getSound(id);
  if (!sound) return null;
  const file = new File(Paths.cache, `sound-${CONTENT_VERSION}-${id}.${EXT[sound.mime] ?? 'bin'}`);
  if (!file.exists) file.write(sound.data);
  return file.uri;
}

/** Zatrzymuje bieżący dźwięk (np. przy zmianie karty). */
export function stopSound() {
  subscription?.remove();
  subscription = null;
  if (player) {
    try {
      player.pause();
      player.remove();
    } catch {
      // odtwarzacz już zwolniony
    }
    player = null;
  }
  emit(null);
}

/** Odtwarza dźwięk o id z bazy; ponowne dotknięcie tego samego zatrzymuje. Jednocześnie gra tylko jeden. */
export async function toggleSound(id: number) {
  const same = playing === id;
  stopSound();
  if (same) return;
  modeReady ??= setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {
    modeReady = null;
  });
  emit(id);
  const [uri] = await Promise.all([soundUri(id).catch(() => null), modeReady]);
  if (playing !== id) return; // w międzyczasie zatrzymano albo wybrano inny dźwięk
  if (!uri) return stopSound();
  const p = createAudioPlayer({ uri });
  player = p;
  subscription = p.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish && player === p) stopSound();
  });
  p.play();
}

/** Id aktualnie granego dźwięku (reaktywnie) albo null. */
export function usePlayingSound(): number | null {
  const [s, setS] = useState<number | null>(playing);
  useEffect(() => {
    listeners.add(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}
