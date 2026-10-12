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
  moduleId: string;
  text: string;
  hint: string | null;
  explanation: string | null;
  mnemonic: string | null;
  imageId: number | null;
  imageAlt: string | null;
  multi: boolean;
  options: Option[];
  explanationImages: ExplanationImage[];
};

export type Course = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  lang: string;
  iconImageId: number | null;
  moduleCount: number;
  questionCount: number;
};

export type QuizModule = {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  kind: string;
  questionCount: number;
};

export type TheoryFigure = {
  id: string;
  chapterId: string;
  title: string;
  caption: string | null;
  alt: string | null;
  ruleRef: string | null;
  imageId: number;
};

export type TheoryChapter = {
  id: string;
  title: string;
  description: string | null;
  figures: TheoryFigure[];
  children: TheoryChapter[];
};
