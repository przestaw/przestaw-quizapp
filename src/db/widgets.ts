import type { CardBlock } from './types';

type Header = { title?: string; note?: string };
type XY = [number, number];
type Box = [number, number, number, number];
type Polygon = { points: string; color: string; stroke?: string; strokeWidth?: number };
type Bitmap = { imageId: number; rect: Box };
export type SoundRow = {
  label: string; pattern: string; soundId: number | null;
  spans?: XY[];
};
export type VectorPanel = {
  viewBox: string; aspectRatio: number; maxWidth?: number;
  title?: string; subtitle?: string; caption?: string;
  circle?: { r: number; color: string };
  background?: Bitmap;
  sprites?: (Bitmap & { angle: number; opacity: number; outline?: string })[];
  guides?: { radius: number; lines?: number[]; rays?: number[] };
  areas?: Polygon[];
  polygons?: Polygon[];
  polylines?: { points: XY[]; color: string; width?: number; dashed?: boolean }[];
  points?: { x: number; y: number; color: string; r?: number }[];
  arcs?: { cx: number; cy: number; r: number; from: number; to: number; color: string; width?: number; arrow?: 'start' | 'end' }[];
  vectors?: {
    from: XY; to: XY; color: string; width?: number; dashed?: boolean; head?: number; hw?: number;
    label?: string; size?: number; halo?: string; lx?: number; ly?: number; dx?: number; dy?: number;
  }[];
  labels?: { text: string; x: number; y: number; size?: number; color?: string; halo?: string }[];
};
type VectorParams = Header & {
  columns?: number; legendPosition?: 'top' | 'bottom';
  legend?: { label: string; color: string; detail?: string }[];
} & ({ panels: VectorPanel[] } | VectorPanel);

export type Mode = 'day' | 'night';
type Pair<T> = Record<Mode, T>;
export type SceneShape = {
  fill?: string; g?: 'ball' | 'side' | 'cap'; s?: [string, number]; w?: number;
} & ({ t: 'path'; d: string } | { t: 'line' | 'rect' | 'circle' | 'ellipse' | 'poly'; p: number[] });
export type LayerParams = Header & {
  view: XY; start: Mode | 'random';
  background: Pair<{ image: number; rect: Box }>;
  own?: Pair<number> & { rect: Box };
  items: {
    image: Pair<number>; rect: Box; fade: XY[];
    foam: [number, number, number, number, number];
    lights: [number, number, number, string][]; shapes: SceneShape[];
  }[];
  lines?: [number, number, number, number, number?][];
  overlay?: Pair<number> & { opacity?: Pair<number>; veil?: Pair<[string, number]> };
};
export type RhythmRow = {
  code: string; name?: string; bracket?: string; color?: string;
  period_s: number; on: [number, number, string?][];
};
export type WidgetParams = {
  'bar-chart': Record<string, unknown>;
  'sector-diagram': Record<string, unknown>;
  'sound-list': Header & {
    rows: SoundRow[]; tokens?: Record<string, { bar?: number; dot?: number; label?: string }>;
  };
  'flow-steps': Header & { steps: { label: string; text?: string }[] };
  'light-rhythm': Header & { rows: RhythmRow[]; span_s: number; autoplay?: boolean; speeds?: number[] };
  'vector-scene': VectorParams;
  'layer-scene': LayerParams;
};
export type WidgetKind = keyof WidgetParams;
export type WidgetBlock = { [K in WidgetKind]: { widget: K; params: WidgetParams[K] } }[WidgetKind]
  | { widget?: null; params?: never }
  | { widget: 'unavailable'; params?: never };

const positive = (x: number) => Number.isFinite(x) && x > 0;
const image = (x: number) => Number.isSafeInteger(x) && x > 0;
const text = (x: unknown) => typeof x === 'string' && x.trim().length > 0;
const numbers = (xs: number[], size: number) => Array.isArray(xs) && xs.length === size && xs.every(Number.isFinite);
const box = (r: number[]) => numbers(r, 4) && r[2] > 0 && r[3] > 0;
const pair = (ids: Pair<number>) => image(ids.day) && image(ids.night);
// Liczba elementów generowanych z proporcji w JSON nie może rosnąć bez ograniczeń.
const maxSegments = 1024;

function validPanel(p: VectorPanel) {
  if (!text(p.viewBox) || !positive(p.aspectRatio)) return false;
  const bounds = p.viewBox.trim().split(/[\s,]+/).map(Number);
  return box(bounds)
    && (!p.background || (image(p.background.imageId) && box(p.background.rect)))
    && (p.sprites ?? []).every(s => image(s.imageId) && box(s.rect) && Number.isFinite(s.angle)
      && Number.isFinite(s.opacity) && s.opacity >= 0 && s.opacity <= 1 && (s.outline == null || text(s.outline)))
    && [p.title, p.subtitle, p.caption].every(value => value == null || typeof value === 'string')
    && (p.polylines ?? []).every(l => l.points.length > 1 && l.points.every(q => numbers(q, 2)))
    && (p.vectors ?? []).every(v => numbers(v.from, 2) && numbers(v.to, 2)
      && (v.from[0] !== v.to[0] || v.from[1] !== v.to[1]) && (v.label == null || typeof v.label === 'string'))
    && (p.arcs ?? []).every(a => positive(a.r) && [a.cx, a.cy, a.from, a.to].every(Number.isFinite))
    && (p.labels ?? []).every(l => text(l.text) && Number.isFinite(l.x) && Number.isFinite(l.y))
    && (p.points ?? []).every(q => Number.isFinite(q.x) && Number.isFinite(q.y))
    && (p.areas ?? []).every(a => text(a.points)) && (p.polygons ?? []).every(a => text(a.points))
    && (!p.guides || (positive(p.guides.radius) && (p.guides.lines ?? []).every(Number.isFinite)
      && (p.guides.rays ?? []).every(Number.isFinite)));
}

function validLayers(p: LayerParams) {
  return numbers(p.view, 2) && p.view.every(positive) && p.view[0] / 55 < maxSegments && ['day', 'night', 'random'].includes(p.start)
    && [p.background.day, p.background.night].every(bg => image(bg.image) && box(bg.rect))
    && (!p.own || (pair(p.own) && box(p.own.rect))) && (!p.overlay || pair(p.overlay))
    && (p.lines ?? []).every(l => Array.isArray(l) && (l.length === 4 || l.length === 5) && l.every(Number.isFinite))
    && p.items.length > 0 && p.items.every(item =>
      pair(item.image) && box(item.rect) && item.fade.every(stop => numbers(stop, 2))
      && numbers(item.foam, 5) && positive(item.foam[4])
      && item.foam[1] > item.foam[0] && (item.foam[1] - item.foam[0]) / item.foam[4] <= maxSegments
      && item.lights.every(l => Number.isFinite(l[0]) && Number.isFinite(l[1]) && positive(l[2]) && text(l[3]))
      && item.shapes.every(s => s.t === 'path' ? text(s.d) : s.t === 'poly' ? s.p.length >= 6 && s.p.length % 2 === 0 && s.p.every(Number.isFinite)
        : numbers(s.p, s.t === 'circle' ? 3 : 4) && ['circle', 'line', 'rect', 'ellipse'].includes(s.t)));
}

function validWidget(b: WidgetBlock): boolean {
  if (b.widget == null) return true;
  if (!b.params || typeof b.params !== 'object' || Array.isArray(b.params)) return false;
  const { widget, params: p } = b;
  if (p.title != null && typeof p.title !== 'string' || p.note != null && typeof p.note !== 'string') return false;
  switch (widget) {
    case 'bar-chart': return Array.isArray(p.series) && Array.isArray(p.groups);
    case 'sector-diagram': return text(p.viewBox) && Number.isFinite(p.aspectRatio);
    case 'sound-list':
      return Array.isArray(p.rows) && p.rows.every(row => text(row.label) && text(row.pattern)
        && (row.spans == null || (Array.isArray(row.spans) && row.spans.length === [...row.pattern].length
          && row.spans.every((span, i, all) => numbers(span, 2) && span[0] >= (i ? all[i - 1][1] : 0) && span[1] > span[0]))));
    case 'flow-steps': return p.steps.length > 0 && p.steps.every(s => text(s.label) && (s.text == null || typeof s.text === 'string'));
    case 'vector-scene':
      return (p.legend ?? []).every(l => text(l.label) && text(l.color) && (l.detail == null || typeof l.detail === 'string'))
        && (p.columns == null || Number.isInteger(p.columns) && positive(p.columns))
        && ('panels' in p ? p.panels.length > 0 && p.panels.every(validPanel) : validPanel(p));
    case 'layer-scene': return validLayers(p);
    case 'light-rhythm':
      return positive(p.span_s) && (p.speeds == null || p.speeds.length > 0 && p.speeds.every(positive))
        && (p.autoplay == null || typeof p.autoplay === 'boolean')
        && p.rows.length > 0 && p.rows.every(row =>
          text(row.code) && (row.name == null || typeof row.name === 'string') && (row.bracket == null || typeof row.bracket === 'string')
          && positive(row.period_s) && row.on.length > 0 && Math.ceil(p.span_s / row.period_s) * row.on.length <= maxSegments
          && row.on.every(([start, len, color]) => Number.isFinite(start) && start >= 0 && start < row.period_s
            && positive(len) && start + len <= row.period_s && text(color ?? row.color)));
    default: return false;
  }
}

/** Uszkodzony blok nie może uniemożliwić otwarcia pozostałych kart. */
export function readTheoryBody(json: string | null, id: string): CardBlock[] {
  function read(blocks: CardBlock[], nested = false): CardBlock[] {
    if (!Array.isArray(blocks)) throw new TypeError('Expected an array of blocks');
    const sizes = new Map<string, number>();
    for (const b of blocks) {
      if (nested && (b?.choice || b?.when)) throw new TypeError('Nested choice');
      if (b?.choice == null) continue;
      const { name, options, scrollToTop, initial, byQuestion, matrix } = b.choice;
      const inRange = (v: number) => Number.isInteger(v) && v >= 0 && v < options.length;
      if (!text(name) || sizes.has(name) || !Array.isArray(options) || options.length < 2 || b.when
        || (scrollToTop != null && typeof scrollToTop !== 'boolean')
        || (initial != null && !inRange(initial))
        || (byQuestion != null && (typeof byQuestion !== 'object' || Array.isArray(byQuestion) || !Object.values(byQuestion).every(inRange)))
        || (matrix != null && (!Array.isArray(matrix.axis) || matrix.axis.length < 2 || !matrix.axis.every(text)
          || ![matrix.corner, matrix.swap, matrix.legend, matrix.examples].every(text)
          || matrix.axis.length ** 2 > options.length
          || !options.slice(0, matrix.axis.length ** 2).every(o => text(o.cell) && (o.color == null || /^#[0-9a-f]{6}$/i.test(o.color)))))
        || !options.every(o => text(o.label) && (o.title == null || text(o.title)) && (o.ruleRef == null || text(o.ruleRef)))) {
        throw new TypeError('Invalid choice');
      }
      sizes.set(name, options.length);
    }
    return blocks.map(b => {
      if (!b || typeof b !== 'object' || Array.isArray(b)) throw new TypeError('Invalid block');
      if (b.when != null && (typeof b.when !== 'object' || Array.isArray(b.when)
        || !Object.entries(b.when).every(([name, index]) => Number.isInteger(index) && index >= 0 && index < (sizes.get(name) ?? 0)))) {
        throw new TypeError('Invalid choice condition');
      }
      if (b.panel) b.panel.blocks = read(b.panel.blocks, true);
      try {
        if (validWidget(b)) return b;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
      }
      console.warn(`Theory ${id}: unsupported or invalid widget: ${b.widget}`);
      return { ...b, widget: 'unavailable', params: undefined };
    });
  }
  try {
    return read(JSON.parse(json ?? '[]'));
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
    console.warn(`Theory ${id}: invalid body`, error);
    return [{ widget: 'unavailable' }];
  }
}

export function selectBlocks(body: CardBlock[], choices: ReadonlyMap<string, number>, questionId?: string) {
  const selected = new Map<string, number>();
  let title: string | undefined, ruleRef: string | undefined;
  for (const { choice } of body) {
    if (!choice) continue;
    const preset = questionId && choice.byQuestion && Object.prototype.hasOwnProperty.call(choice.byQuestion, questionId)
      ? choice.byQuestion[questionId] : undefined;
    const index = choices.get(choice.name) ?? preset ?? choice.initial ?? 0;
    const option = choice.options[index] ?? choice.options[0];
    selected.set(choice.name, choice.options[index] ? index : 0);
    title = option.title ?? title;
    ruleRef = option.ruleRef ?? ruleRef;
  }
  const blocks = body.filter(b => !b.when || Object.entries(b.when).every(([k, v]) => selected.get(k) === v));
  return { blocks, selected, title, ruleRef };
}

export function replacesMainImage(b: CardBlock): boolean {
  return b.imageId != null || (b.widget != null && b.widget !== 'unavailable' && b.widget !== 'light-rhythm');
}
