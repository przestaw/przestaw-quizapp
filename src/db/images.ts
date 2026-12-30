// Grafiki z content.db (tabela `images`), z pamięcią podręczną LRU i hookiem dla widoków.
import { useEffect, useState } from 'react';
import { getContentDb } from './content';
import type { LayerParams, Mode, VectorPanel } from './types';

export type DbImageData = { width: number | null; height: number | null } & ({ uri: string } | { xml: string });

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Koduje bajty do Base64 (z dopełnieniem `=`). */
export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < n ? bytes[i + 1] : 0;
    const b2 = i + 2 < n ? bytes[i + 2] : 0;
    parts.push(
      A[b0 >> 2] + A[((b0 & 3) << 4) | (b1 >> 4)] + (i + 1 < n ? A[((b1 & 15) << 2) | (b2 >> 6)] : '=') + (i + 2 < n ? A[b2 & 63] : '='),
    );
  }
  return parts.join('');
}

const MAX_CACHE = 80;
const cache = new Map<number, Promise<DbImageData | null>>();

/** Raster jako data URI lub SVG jako XML z wymiarami (cache LRU do 80 pozycji); null = brak w bazie. */
export function getImage(id: number): Promise<DbImageData | null> {
  const hit = cache.get(id);
  if (hit) {
    cache.delete(id); // odświeżenie kolejności LRU
    cache.set(id, hit);
    return hit;
  }
  const p = (async () => {
    const db = await getContentDb();
    const row = await db.getFirstAsync<{ mime: string; width: number | null; height: number | null; data: Uint8Array }>(
      'SELECT mime, width, height, data FROM images WHERE id = ?',
      [id],
    );
    if (!row) return null;
    const { mime, width, height, data } = row;
    if (mime === 'image/svg+xml') return { xml: new TextDecoder().decode(data), width, height };
    return { uri: `data:${mime};base64,${toBase64(data)}`, width, height };
  })();
  cache.set(id, p);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as number);
  p.catch(() => cache.delete(id));
  return p;
}

async function raster(id: number) {
  const image = await getImage(id);
  if (!image || !('uri' in image)) throw new Error(`Invalid scene bitmap: ${id}`);
  return image.uri;
}

export async function getPanelImages(p: VectorPanel) {
  const [background, sprites] = await Promise.all([
    p.background && raster(p.background.imageId),
    Promise.all((p.sprites ?? []).map(s => raster(s.imageId))),
  ]);
  return { background, sprites };
}

/** Wszystkie warstwy trybu muszą być gotowe, zanim pokażemy scenę. */
export async function getSceneImages(p: LayerParams, mode: Mode) {
  const [background, items, own, overlay] = await Promise.all([
    raster(p.background[mode].image),
    Promise.all(p.items.map(item => raster(item.image[mode]))),
    p.own && raster(p.own[mode]),
    p.overlay && raster(p.overlay[mode]),
  ]);
  return { background, items, own, overlay };
}

/** Surowe bajty grafiki (np. do eksportu talii Anki), bez cache; null = brak w bazie. */
export async function getImageBytes(id: number): Promise<{ mime: string; data: Uint8Array } | null> {
  const db = await getContentDb();
  return db.getFirstAsync<{ mime: string; data: Uint8Array }>('SELECT mime, data FROM images WHERE id = ?', [id]);
}

/** Hook wczytujący grafikę po id; `loading` = true do czasu wczytania grafiki dla bieżącego id (id puste → brak grafiki). */
export function useDbImage(id: number | null | undefined): { image: DbImageData | null; loading: boolean } {
  const [state, setState] = useState<{ id: number | null; image: DbImageData | null }>({ id: null, image: null });
  useEffect(() => {
    let alive = true;
    if (id == null) return;
    getImage(id)
      .then((image) => alive && setState({ id, image }))
      .catch(() => alive && setState({ id, image: null }));
    return () => {
      alive = false;
    };
  }, [id]);
  if (id == null) return { image: null, loading: false };
  return { image: state.id === id ? state.image : null, loading: state.id !== id };
}
