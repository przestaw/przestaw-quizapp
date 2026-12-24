import { darkenForWhiteText, lightenForDarkBackground } from './color';

const palette = [
  { id: 'steel', bar: '#1C3A4B', line: '#4F8FB0' },
  { id: 'violet', bar: '#2B2158', line: '#7950F2' },
  { id: 'green', bar: '#14342A', line: '#3FB68B' },
  { id: 'teal', bar: '#103A3F', line: '#2CB5C0' },
  { id: 'amber', bar: '#3D2E0E', line: '#F59F00' },
  { id: 'red', bar: '#43191C', line: '#E5484D' },
  { id: 'graphite', bar: '#26262F', line: '#8A8A9A' },
] as const;

export function accentTokens(a: (typeof palette)[number]) {
  return {
    ...a,
    fill: darkenForWhiteText(a.line),
    onFill: '#FFFFFF',
    // Każda belka jest jaśniejsza od tła karty, więc wymaga większego rozjaśnienia.
    accentText: lightenForDarkBackground(a.line, a.bar),
  };
}

export type AccentId = (typeof palette)[number]['id'];
export type AccentTokens = ReturnType<typeof accentTokens>;
export const ACCENTS: readonly AccentTokens[] = palette.map(accentTokens);
