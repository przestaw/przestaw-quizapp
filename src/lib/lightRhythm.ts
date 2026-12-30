import type { RhythmRow } from '../db/types';

export function lampColor(row: RhythmRow, time: number): string | null {
  const t = time % row.period_s;
  for (const [start, length, color] of row.on) {
    if (t >= start && t < start + length) return color ?? row.color ?? null;
  }
  return null;
}

/** Pasek pokazuje wszystkie powtórzenia w oknie, także niepełny ostatni okres. */
export function windowSegments(row: RhythmRow, span: number) {
  const cycles = Math.ceil(span / row.period_s);
  if (!Number.isSafeInteger(cycles) || cycles < 1) throw new RangeError('Invalid rhythm window');
  const segments: { start: number; len: number; color?: string }[] = [];
  for (let cycle = 0; cycle < cycles; cycle++) {
    for (const [offset, length, color] of row.on) {
      const start = cycle * row.period_s + offset;
      if (start < span) segments.push({ start, len: Math.min(length, span - start), color: color ?? row.color });
    }
  }
  return segments;
}
