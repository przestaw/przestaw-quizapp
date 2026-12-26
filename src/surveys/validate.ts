import { EXPORT_META_COLUMNS, buildColumns, scoreColumn, scoreKey } from './csv';
import { SCORE_METHODS, scoreKeys } from './score';
import type { ChoiceItem, Item, ItemScore, Participant, Scale, Section, ShowIf, Survey, SurveyOption } from './types';

// Walidacja definicji ankiety (format `przestaw-survey`, doc/ANKIETY.md). Błąd zatrzymuje start z nazwą pola.

export const SURVEY_FORMAT = 'przestaw-survey';
/** Wersja 2: skala może zadeklarować `subscales` i `total`. Wersja 1 nadal jest czytana. */
export const SURVEY_FORMAT_VERSION = 2;

type Obj = Record<string, unknown>;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function fail(path: string, msg: string): never {
  throw new Error(`Survey definition, ${path}: ${msg}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'expected an object');
  return v as Obj;
}

function onlyKeys(o: Obj, path: string, allowed: string[]) {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(path, `unknown key "${k}"`);
}

function str(o: Obj, k: string, path: string): string {
  const v = o[k];
  if (typeof v !== 'string' || v.trim() === '') fail(`${path}.${k}`, 'expected a non-empty string');
  return v;
}

function id(o: Obj, k: string, path: string): string {
  const v = str(o, k, path);
  if (!ID_RE.test(v) || v in Object.prototype || v.length > 100) fail(`${path}.${k}`, `invalid id "${v}"`);
  return v;
}

function optBool(o: Obj, k: string, path: string): boolean | undefined {
  const v = o[k];
  if (v !== undefined && typeof v !== 'boolean') fail(`${path}.${k}`, 'expected true or false');
  return v as boolean | undefined;
}

function list(o: Obj, k: string, path: string): unknown[] {
  const v = o[k];
  if (!Array.isArray(v) || v.length === 0) fail(`${path}.${k}`, 'expected a non-empty array');
  return v;
}

function unique(ids: string[], path: string) {
  const seen = new Set<string>();
  for (const x of ids) {
    if (seen.has(x)) fail(path, `duplicate id "${x}"`);
    seen.add(x);
  }
}

function showIf(o: Obj, path: string): ShowIf | undefined {
  if (o.showIf === undefined) return undefined;
  const s = obj(o.showIf, `${path}.showIf`);
  onlyKeys(s, `${path}.showIf`, ['id', 'is']);
  return { id: id(s, 'id', `${path}.showIf`), is: str(s, 'is', `${path}.showIf`) };
}

function option(raw: unknown, path: string): SurveyOption {
  const o = obj(raw, path);
  onlyKeys(o, path, ['id', 'text', 'exclusive', 'input']);
  const out: SurveyOption = { id: id(o, 'id', path), text: str(o, 'text', path) };
  const exclusive = optBool(o, 'exclusive', path);
  if (exclusive !== undefined) out.exclusive = exclusive;
  if (o.input !== undefined) {
    const p = `${path}.input`;
    const i = obj(o.input, p);
    onlyKeys(i, p, ['label', 'numeric', 'multiline']);
    out.input = { label: str(i, 'label', p) };
    const numeric = optBool(i, 'numeric', p);
    const multiline = optBool(i, 'multiline', p);
    if (numeric !== undefined) out.input.numeric = numeric;
    if (multiline !== undefined) out.input.multiline = multiline;
  }
  return out;
}

function score(raw: unknown, path: string, options: number): ItemScore {
  const o = obj(raw, path);
  onlyKeys(o, path, ['scale', 'subscale', 'points', 'pair', 'whenHidden']);
  const points = list(o, 'points', path);
  if (points.length !== options || points.some((p) => typeof p !== 'number' || !Number.isFinite(p)))
    fail(`${path}.points`, `expected ${options} numbers, one per option`);
  const out: ItemScore = { scale: str(o, 'scale', path), points: points as number[] };
  if (o.subscale !== undefined) {
    out.subscale = str(o, 'subscale', path);
    if (!out.subscale.trim()) fail(`${path}.subscale`, 'empty subscale name');
  }
  if (o.pair !== undefined) out.pair = str(o, 'pair', path);
  if (o.whenHidden !== undefined) {
    if (o.whenHidden !== 'zero' && o.whenHidden !== 'skip') fail(`${path}.whenHidden`, 'expected "zero" or "skip"');
    out.whenHidden = o.whenHidden;
  }
  return out;
}

function scales(raw: unknown, path: string, all: Item[], version: number): Record<string, Scale> | undefined {
  const scored = all.filter((i): i is ChoiceItem & { score: ItemScore } => i.type === 'single' && !!i.score);
  if (raw === undefined) {
    if (scored.length) fail(`${path}.scales`, 'scored questions need a scales object');
    return undefined;
  }
  const o = obj(raw, `${path}.scales`);
  const out: Record<string, Scale> = {};
  for (const [name, v] of Object.entries(o)) {
    const p = `${path}.scales["${name}"]`;
    if (!name.trim()) fail(p, 'empty scale name');
    const s = obj(v, p);
    onlyKeys(s, p, version >= 2 ? ['method', 'subscales', 'total'] : ['method']);
    const method = str(s, 'method', p);
    if (!(method in SCORE_METHODS)) fail(`${p}.method`, `unknown method "${method}", expected ${Object.keys(SCORE_METHODS).join(', ')}`);
    const own = scored.filter((i) => i.score.scale === name);
    if (!own.length) fail(p, 'no question uses this scale');
    out[name] = { method };
    if (s.subscales !== undefined) {
      const subs = list(s, 'subscales', p);
      if (subs.some((x) => typeof x !== 'string' || !x.trim())) fail(`${p}.subscales`, 'expected non-empty names');
      unique(subs as string[], `${p}.subscales`);
      for (const sub of subs as string[]) if (!own.some((i) => i.score.subscale === sub)) fail(`${p}.subscales`, `no question uses subscale "${sub}"`);
      for (const i of own) if (i.score.subscale !== undefined && !(subs as string[]).includes(i.score.subscale))
        fail(`${path} item "${i.id}".score.subscale`, `"${i.score.subscale}" is not listed in scales["${name}"].subscales`);
      out[name].subscales = subs as string[];
    }
    if (s.total !== undefined) {
      if (s.total !== 'items' && s.total !== 'subscales') fail(`${p}.total`, 'expected "items" or "subscales"');
      // Wynik z podskal: pytanie spoza podskali przepadłoby, więc każde musi mieć podskalę.
      if (s.total === 'subscales') {
        if (!out[name].subscales) fail(`${p}.total`, '"subscales" needs a subscales list');
        const loose = own.find((i) => i.score.subscale === undefined);
        if (loose) fail(`${path} item "${loose.id}".score`, `scale "${name}" is computed from subscales, so the question needs a subscale`);
      }
      out[name].total = s.total;
    }
  }
  const pairs = new Map<string, (ChoiceItem & { score: ItemScore })[]>();
  for (const i of scored) {
    if (!(i.score.scale in out)) fail(`${path} item "${i.id}".score.scale`, `unknown scale "${i.score.scale}"`);
    if (i.score.pair) pairs.set(i.score.pair, [...(pairs.get(i.score.pair) ?? []), i]);
  }
  for (const [pair, items] of pairs) {
    if (items.length < 2) fail(`${path} pair "${pair}"`, `only one question ("${items[0].id}")`);
    if (items.some((i) => i.score.scale !== items[0].score.scale)) fail(`${path} pair "${pair}"`, 'questions belong to different scales');
    if (items.some((i) => i.score.subscale !== items[0].score.subscale)) fail(`${path} pair "${pair}"`, 'questions belong to different subscales');
  }
  for (const i of scored) {
    const key = i.score.subscale === undefined ? undefined : scoreKey(i.score.scale, i.score.subscale);
    if (key !== undefined && key in out) fail(`${path} item "${i.id}".score.subscale`, `result "${key}" collides with a scale name`);
  }
  return out;
}

function item(raw: unknown, path: string): Item {
  const o = obj(raw, path);
  const type = str(o, 'type', path);
  const base = { id: id(o, 'id', path), text: str(o, 'text', path) };
  const cond = showIf(o, path);
  const withCond = <T extends object>(x: T) => (cond ? { ...x, showIf: cond } : x);

  if (type === 'heading' || type === 'note') {
    onlyKeys(o, path, ['type', 'id', 'text', 'showIf']);
    return withCond({ type, ...base });
  }
  const optional = optBool(o, 'optional', path);
  const common = withCond(optional === undefined ? base : { ...base, optional });

  if (type === 'single' || type === 'multi') {
    onlyKeys(o, path, ['type', 'id', 'text', 'optional', 'showIf', 'options', 'inline', 'score']);
    const options = list(o, 'options', path).map((r, i) => option(r, `${path}.options[${i}]`));
    if (options.length < 2 || options.length > 12) fail(path, 'expected 2..12 options');
    unique(options.map((x) => x.id), `${path}.options`);
    const inline = optBool(o, 'inline', path);
    const out: ChoiceItem = { type, ...common, options, ...(inline === undefined ? {} : { inline }) };
    if (o.score !== undefined) {
      if (type !== 'single') fail(`${path}.score`, 'only single-choice questions can be scored');
      out.score = score(o.score, `${path}.score`, options.length);
    }
    return out;
  }
  if (type === 'number' || type === 'text' || type === 'date') {
    onlyKeys(o, path, ['type', 'id', 'text', 'optional', 'showIf', 'unit', 'multiline']);
    const unit = o.unit === undefined ? undefined : str(o, 'unit', path);
    const multiline = optBool(o, 'multiline', path);
    return { type, ...common, ...(unit === undefined ? {} : { unit }), ...(multiline === undefined ? {} : { multiline }) };
  }
  if (type === 'table') {
    onlyKeys(o, path, ['type', 'id', 'text', 'optional', 'showIf', 'rows', 'columns']);
    const rows = o.rows;
    if (typeof rows !== 'number' || !Number.isInteger(rows) || rows < 1 || rows > 100) fail(`${path}.rows`, 'expected 1..100 rows');
    const columns = list(o, 'columns', path).map((r, i) => {
      if (i >= 24) fail(path, 'too many columns');
      const p = `${path}.columns[${i}]`;
      const c = obj(r, p);
      onlyKeys(c, p, ['id', 'label']);
      return { id: id(c, 'id', p), label: str(c, 'label', p) };
    });
    unique(columns.map((c) => c.id), `${path}.columns`);
    return { type, ...common, rows, columns };
  }
  return fail(`${path}.type`, `unknown type "${type}"`);
}

function participant(raw: unknown, path: string, items: Map<string, Item>): Participant {
  const o = obj(raw, path);
  onlyKeys(o, path, ['codeField', 'codePrefix', 'codeDigits', 'dateField', 'carryOver']);
  const ref = (k: string, type: Item['type']) => {
    const v = str(o, k, path);
    if (items.get(v)?.type !== type) fail(`${path}.${k}`, `"${v}" is not a question of type ${type}`);
    return v;
  };
  const digits = o.codeDigits;
  if (typeof digits !== 'number' || !Number.isInteger(digits) || digits < 1 || digits > 9) fail(`${path}.codeDigits`, 'expected an integer 1..9');
  const out: Participant = { codeField: ref('codeField', 'text'), codePrefix: str(o, 'codePrefix', path), codeDigits: digits, carryOver: [] };
  if (o.dateField !== undefined) out.dateField = ref('dateField', 'date');
  if (o.carryOver !== undefined) {
    const carry = o.carryOver;
    if (!Array.isArray(carry) || carry.some((x) => typeof x !== 'string' || !items.has(x))) fail(`${path}.carryOver`, 'expected a list of question ids');
    out.carryOver = carry as string[];
  }
  return out;
}

/** Sprawdza surowy JSON ankiety i zwraca jej definicję; nieznany klucz, typ lub odwołanie jest błędem. */
export function parseSurvey(raw: unknown, where = 'survey'): Survey {
  const o = obj(raw, where);
  onlyKeys(o, where, ['format', 'version', 'id', 'revision', 'title', 'participant', 'sections', 'scales']);
  if (o.format !== SURVEY_FORMAT) fail(`${where}.format`, `expected "${SURVEY_FORMAT}"`);
  if (o.version !== 1 && o.version !== SURVEY_FORMAT_VERSION) fail(`${where}.version`, `expected 1 or ${SURVEY_FORMAT_VERSION}`);
  const path = `${where} "${id(o, 'id', where)}"`;

  const sections: Section[] = list(o, 'sections', path).map((r, i) => {
    const p = `${path}.sections[${i}]`;
    const s = obj(r, p);
    onlyKeys(s, p, ['id', 'survey', 'title', 'items']);
    return { id: id(s, 'id', p), survey: str(s, 'survey', p), title: str(s, 'title', p), items: list(s, 'items', p).map((x, j) => item(x, `${p}.items[${j}]`)) };
  });
  unique(sections.map((s) => s.id), `${path}.sections`);
  const all = sections.flatMap((s) => s.items);
  unique(all.map((i) => i.id), `${path} items`);
  const items = new Map(all.map((i) => [i.id, i]));

  for (const i of all) {
    if (!i.showIf) continue;
    const target = items.get(i.showIf.id);
    if (target?.type !== 'single') fail(`${path} item "${i.id}".showIf.id`, `"${i.showIf.id}" is not a single-choice question`);
    if (!(target as ChoiceItem).options.some((x) => x.id === i.showIf?.is)) fail(`${path} item "${i.id}".showIf.is`, `"${i.showIf.is}" is not an option of "${target.id}"`);
  }

  const scaleMap = scales(o.scales, path, all, o.version as number);
  // Klucze odpowiedzi (dopiski, komórki, kolumny 0/1) są budowane z id, więc nie mogą się pokryć.
  unique(['id', ...buildColumns(sections).map((c) => c.name)], `${path} answer keys`);
  return {
    id: id(o, 'id', where),
    revision: str(o, 'revision', path),
    title: str(o, 'title', path),
    participant: participant(o.participant, `${path}.participant`, items),
    sections,
    ...(scaleMap ? { scales: scaleMap } : {}),
  };
}

/** Sprawdza listę ankiet z konfiguracji aplikacji (unikalne id). */
export function parseSurveys(raw: readonly unknown[]): Survey[] {
  const out = raw.map((r, i) => parseSurvey(r, `surveys[${i}]`));
  unique(out.map((s) => s.id), 'surveys');
  return out;
}

/**
 * Kolumny CSV nie mogą się pokryć z metadanymi eksportu ani z wynikami skal. Sprawdzane przy imporcie,
 * nie przy odczycie: format zapisany przed tą regułą nie może zablokować listy ankiet.
 */
export function checkExportColumns(s: Survey) {
  unique([...EXPORT_META_COLUMNS, ...buildColumns(s.sections).map((c) => c.name), ...scoreKeys(s).map((k) => scoreColumn(k.key))],
    `Survey "${s.id}" CSV columns`);
}


