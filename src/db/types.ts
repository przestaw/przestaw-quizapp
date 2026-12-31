// Typy modelu treści (content.db). Kod zna tylko KSZTAŁT danych — znaczenie treści (temat, nazwy, parametry) jest w bazie.
import type { WidgetBlock } from './widgets';
export type { LayerParams, Mode, RhythmRow, SceneShape, SoundRow, VectorPanel, WidgetKind, WidgetParams } from './widgets';

export type Option = {
  id: string;
  text: string | null; // null = odpowiedź będąca samą grafiką
  imageId: number | null;
  imageAlt: string | null;
  correct: boolean;
  feedback: string | null;
};

export type ExplanationImage = { imageId: number; caption: string | null; alt: string | null };

export type Question = {
  id: string;
  text: string;
  hint: string | null;
  explanation: string | null;
  mnemonic: string | null;
  imageId: number | null;
  imageAlt: string | null;
  multi: boolean;
  lang: string | null;
  glossarySuppress: string[];
  options: Option[];
  explanationImages: ExplanationImage[];
};

/** Egzamin próbny kursu (kolumny `courses.exam_*`). */
export type ExamConfig = { questions: number; minutes: number; passPercent: number };

export type Course = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  lang: string;
  iconImageId: number | null;
  moduleCount: number;
  questionCount: number;
  /** null = kurs bez egzaminu próbnego. */
  exam: ExamConfig | null;
};

export type QuizModule = {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  kind: string;
  imageId: number | null; // opcjonalna ikona modułu, także dla przyszłych kursów PL
  questionCount: number;
};

/** Odcień znacznika (tag karty, odznaka modułu). */
export type Tone = 'success' | 'gold' | 'neutral';

export type CardStep = { text: string; imageId: number | null };

/**
 * Blok treści karty (`theory_figures.body`). Pola są niezależne i łączą się dowolnie; kolejność renderowania w bloku:
 * placeholder, heading, text, imageId, steps, bullets, gallery, widget, panel.
 */
export type CardBlock = WidgetBlock & {
  choice?: {
    name: string;
    options: { label: string; title?: string; ruleRef?: string; cell?: string; color?: string }[];
    initial?: number;
    byQuestion?: Record<string, number>;
    matrix?: { axis: string[]; corner: string; swap: string; legend: string; examples: string };
    scrollToTop?: boolean;
  };
  when?: Record<string, number>;
  heading?: string | null;
  text?: string | null;
  /** Tekst przygaszony (np. „w przygotowaniu”). */
  muted?: boolean;
  imageId?: number | null;
  caption?: string | null;
  /** Limit wysokości obrazów bloku (obraz, kroki, galeria). */
  maxHeight?: number;
  /** Kolejne obrazy z `grid` układane po dwa w rzędzie. */
  grid?: boolean;
  /** Numerowane kroki z opcjonalną ilustracją. */
  steps?: CardStep[];
  bullets?: string[];
  gallery?: { imageId: number; caption: string | null }[];
  /** Ramka z tekstem w miejscu brakującej ilustracji. */
  placeholder?: string;
  /** Wyróżniona ramka z własnym tytułem i blokami (np. wariant). */
  panel?: { title?: string | null; subtitle?: string | null; blocks: CardBlock[] };
};

export type TheoryFigure = {
  id: string;
  chapterId: string;
  title: string;
  subtitle: string | null;
  tag: { label: string; tone: Tone } | null;
  caption: string | null;
  alt: string | null;
  ruleRef: string | null;
  imageId: number | null;
  body: CardBlock[];
  extraImages: { imageId: number; caption: string | null }[];
};

/** Opcje układu rozdziału (`theory_chapters.options`); brak klucza = wartość domyślna. */
export type ChapterOptions = {
  /** Etykieta karty w nagłówku pagera („ETYKIETA n/m”); domyślnie tytuł działu. */
  itemLabel?: string;
  /** Szablon nagłówka listy kart z `{n}`; domyślnie i18n `theory.cards`. */
  listLabel?: string;
  /** Miniatury na liście kart (domyślnie tak). */
  listThumbs?: boolean;
  /** Ikona i opis działu nad listą (domyślnie tak). */
  intro?: boolean;
  /** Linia „dział · przepis” pod tytułem karty (domyślnie tak). */
  cardSection?: boolean;
  /** Justowanie tekstu kart (domyślnie tak). */
  justify?: boolean;
};

export type TheoryChapter = {
  id: string;
  lang: string;
  title: string;
  description: string | null;
  iconImageId: number | null;
  options: ChapterOptions;
  figures: TheoryFigure[];
  children: TheoryChapter[];
};

/** Powiązanie pytanie → karta Teorii („Zobacz w teorii”). */
export type TheoryLink = { targetId: string; title: string };

export type GlossaryTerm = { id: string; term: string; aliases?: string[]; definition: string; category: string | null };

/** Próg rangi (`ranks`); nazwa rangi to tekst UI `rank.<id>`. */
export type Rank = { id: string; minLevel: number };

export type Avatar = { id: string; name: string; imageId: number; alt: string | null };
