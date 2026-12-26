import { APP_CONFIG } from '@quiz/appConfig';
import { parseSurveys } from './validate';
import type { Survey } from './types';

// Fasada ankiet dla ekranów: zapis sesji i data dnia bez importu warstwy db/user.
export { createSurveySession, deleteSurveySession, getSurveySession, getSurveySessions, saveSurveyAnswers, type SurveySession } from '../db/surveys';
export { dayKey } from '../user/srs';

/** Czy aplikacja ma ankiety (zakładka „Ankiety”). */
export const surveysEnabled = APP_CONFIG.surveys.length > 0;

let cache: Survey[] | null = null;

/** Ankiety z konfiguracji aplikacji po walidacji. ContentGate wywołuje to przy starcie, więc błąd definicji zatrzymuje start. */
export function getSurveys(): Survey[] {
  if (!cache) cache = parseSurveys(APP_CONFIG.surveys);
  return cache;
}

export function getSurvey(id: string): Survey {
  const survey = getSurveys().find((s) => s.id === id);
  if (!survey) throw new Error(`Unknown survey "${id}"`);
  return survey;
}

