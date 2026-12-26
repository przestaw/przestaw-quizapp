// Pliki eksportu ankiet: wyniki (CSV z opisem kolumn albo JSONL) i definicje (JSON 'przestaw-survey'), bez zapisu na dysk.
import type { SurveySession } from '../surveys';
import { exportData, exportName, exportScope, shortId, splitExportable } from '../surveys/export';
import type { Survey } from '../surveys/types';
import { SURVEY_FORMAT, SURVEY_FORMAT_VERSION } from '../surveys/validate';

export type ExportFile = { name: string; mime: string; content: string; count: number };
export type SkippedSession = { id: string; code: string; reason: string };

/**
 * Wyniki jednej albo wielu ankiet, plik na ankietę. Egzemplarz bez odpowiedzi na widoczne pytanie punktowane
 * (splitExportable) albo bez definicji ankiety (`unknownReason`) nie trafia do pliku i wraca w `skipped`.
 */
export function surveyResultFiles(
  surveys: Survey[], sessions: SurveySession[], format: 'csv' | 'jsonl', unknownReason: (surveyId: string) => string, when = new Date(),
): { files: ExportFile[]; skipped: SkippedSession[] } {
  const files: ExportFile[] = [];
  const skipped: SkippedSession[] = [];
  const known = new Set(surveys.map((s) => s.id));
  for (const s of sessions) {
    if (!known.has(s.surveyId)) skipped.push({ id: s.id, code: '', reason: `${shortId(s.id)} – ${unknownReason(s.surveyId)}` });
  }
  for (const survey of surveys) {
    const split = splitExportable(survey, sessions);
    skipped.push(...split.skipped);
    if (split.ok.length === 0) continue;
    const scope = exportScope([survey], split.ok);
    if (format === 'jsonl') {
      files.push({ name: exportName(survey.title, when, '.jsonl'), mime: 'application/jsonl', content: exportData(scope, 'jsonl'), count: split.ok.length });
    } else {
      files.push({ name: exportName(survey.title, when, '.csv'), mime: 'text/csv', content: exportData(scope, 'csv'), count: split.ok.length });
      files.push({ name: exportName(survey.title, when, '-opis-kolumn.csv'), mime: 'text/csv', content: exportData(scope, 'opis'), count: 0 });
    }
  }
  return { files, skipped };
}

/** Definicja ankiety w formacie 'przestaw-survey' (jak eksport w KotnikSurvey); `archived` nie trafia do pliku. */
export function surveyDefinitionFiles(surveys: Survey[], when = new Date()): ExportFile[] {
  return surveys.map((survey) => {
    const { archived, ...plain } = survey;
    const content = JSON.stringify({ format: SURVEY_FORMAT, version: SURVEY_FORMAT_VERSION, ...plain, title: archived?.title ?? survey.title }, null, 2);
    return { name: exportName(survey.title, when, '-format.json'), mime: 'application/json', content, count: 1 };
  });
}
