// Funkcje CZYSTE: segmentowanie tekstu na fragmenty z terminami słownika. Bez importów.
// Reguły: GAMIFICATION_DESIGN.md §12. Dopasowanie bez rozróżniania wielkości liter, na granicach słów,
// dłuższe frazy pierwsze. Termin i jego aliasy (np. polskie formy odmienione) dają ten sam id;
// opcjonalna angielska liczba mnoga (-s / -es) tylko dla lang = 'en'.

export type GlossaryTerm = { id: string; term: string; aliases?: string[]; definition: string; category?: string | null };
export type Segment = { text: string; termId: string | null };

// Znaki „słowa”: litery łacińskie (z polskimi), cyfry.
const WORD = 'A-Za-z0-9\\u00C0-\\u024F';

export type Matcher = { regex: RegExp; idByTerm: Map<string, string> } | null;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Buduje dopasowanie terminów i aliasów (dłuższe frazy pierwsze); null = brak terminów. */
export function buildMatcher(terms: GlossaryTerm[], lang = 'en'): Matcher {
  const idByTerm = new Map<string, string>();
  for (const t of terms) {
    for (const phrase of [t.term, ...(t.aliases ?? [])]) {
      const key = typeof phrase === 'string' ? phrase.trim().toLowerCase() : '';
      if (key && !idByTerm.has(key)) idByTerm.set(key, t.id);
    }
  }
  if (idByTerm.size === 0) return null;
  const alts = Array.from(idByTerm.keys())
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|');
  // (1) znak przed frazą lub początek, (2) fraza, potem (tylko EN) opcjonalna liczba mnoga i koniec słowa
  const plural = lang === 'en' ? '(?:s|es)?' : '';
  const regex = new RegExp(`(^|[^${WORD}])(${alts})${plural}(?![${WORD}])`, 'gi');
  return { regex, idByTerm };
}

/**
 * Dzieli tekst na segmenty; segment z `termId` to fraza słownika. Terminy z `suppress` nie są wyróżniane, dopóki `revealed` = false
 * (żeby definicja nie zdradzała odpowiedzi przed sprawdzeniem).
 */
export function segmentGlossaryText(text: string, matcher: Matcher, suppress: readonly string[] = [], revealed = true): Segment[] {
  if (!matcher || !text) return [{ text, termId: null }];
  const hidden = new Set(revealed ? [] : suppress);
  const re = new RegExp(matcher.regex.source, matcher.regex.flags);
  const out: Segment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index + m[1].length;
    const end = m.index + m[0].length;
    const id = matcher.idByTerm.get(m[2].toLowerCase());
    if (id && !hidden.has(id)) {
      if (start > last) out.push({ text: text.slice(last, start), termId: null });
      out.push({ text: text.slice(start, end), termId: id });
      last = end;
    }
    if (re.lastIndex === m.index) re.lastIndex++; // zabezpieczenie przed pętlą przy pustym dopasowaniu
  }
  if (last < text.length) out.push({ text: text.slice(last), termId: null });
  return out.length ? out : [{ text, termId: null }];
}
