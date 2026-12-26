import { getSurveySessions, listFormats, saveSurveyAnswers, storeDrafts, storeFormat, type SurveySession } from '../db/surveys';
import { dayKey } from '../user/srs';
import { normalizeDefinition } from './definition';
import { validateResponse } from './logic';
import type { Answers, Survey } from './types';
import { checkExportColumns, parseSurvey, parseSurveys } from './validate';

export { deleteSurveySession, storeDrafts, type SurveySession } from '../db/surveys';

/** Starszy formularz jest potrzebny tylko do odczytu zachowanych egzemplarzy. */
export async function loadCollection(bundled: unknown, previous: { id: string }, onFormats: (surveys: Survey[]) => void) {
  const rows = await getSurveySessions();
  const stored = await listFormats();
  const saved = stored.map(f => normalizeDefinition(f.definition));
  const current = normalizeDefinition(bundled);
  const active = parseSurvey(current);
  const savedIds = saved.map(raw => parseSurvey(raw).id);
  const old = rows.some(r => r.surveyId === previous.id) && active.id !== previous.id && !savedIds.includes(previous.id)
    ? [previous] : [];
  const matching = saved[savedIds.indexOf(active.id)];
  if (matching && JSON.stringify(parseSurvey(matching)) !== JSON.stringify(active))
    throw Error('Inna definicja ankiety ma to samo ID.');
  // Starsza wersja wbudowanej ankiety zostaje tylko dla zapisanych egzemplarzy. Formaty sprzed znacznika
  // (bundled = null) rozpoznaje tytuł wbudowanej ankiety.
  const used = new Set(rows.map(r => r.surveyId));
  const flags = new Map(savedIds.map((id, i) => [id, stored[i].bundled]));
  const older = (s: Survey) => s.id !== active.id
    && (flags.get(s.id) === true || (flags.get(s.id) === null && s.title === active.title));
  // Formularze pozostają dostępne nawet wtedy, gdy zapis nowego formatu się nie uda.
  onFormats(parseSurveys([current, ...old, ...saved.filter(raw => raw !== matching)])
    .filter(s => !older(s) || used.has(s.id))
    .map(s => older(s) || s.id === previous.id && s.id !== active.id
      ? { ...s, title: older(s) ? `${s.title} (poprzednia wersja)` : s.title, archived: { title: s.title } } : s));
  if (!matching) await storeFormat(active.id, current, true);
  return rows;
}

export async function importFormat(raw: unknown, surveys: Survey[]) {
  const survey = parseSurvey(normalizeDefinition(raw));
  checkExportColumns(survey);
  if (surveys.some(s => s.id === survey.id)) throw Error('Format o tym ID już istnieje. Nie zastąpiono danych.');
  // Ukryta starsza wersja wbudowanej ankiety: ten sam plik przywraca ją na listę, inny o tym ID jest odrzucany.
  const hidden = (await listFormats()).map(f => parseSurvey(normalizeDefinition(f.definition))).find(s => s.id === survey.id);
  if (hidden && JSON.stringify(hidden) !== JSON.stringify(survey)) throw Error('Format o tym ID już istnieje. Nie zastąpiono danych.');
  await storeFormat(survey.id, raw, false);
  return survey;
}

export async function startDraft(survey: Survey, uuid: string) {
  const id = `TEL-${uuid}`;
  const answers: Answers = {};
  if (survey.participant.dateField) answers[survey.participant.dateField] = dayKey(new Date());
  await storeDrafts(survey.id, [{ id, answers, review: null }]);
  return id;
}

export function resumeSection(survey: Survey, record: SurveySession) {
  return record.ready ? null : Math.max(0, survey.sections.findIndex(s => s.id === record.lastSectionId));
}

export function saveDraft(id: string, answers: Answers, sectionId?: string | null) {
  return saveSurveyAnswers(id, answers, false, sectionId);
}

export async function finishForm(survey: Survey, id: string, answers: Answers, sectionId: string | null | undefined,
  dirty: boolean, approve: boolean) {
  if (approve) validateResponse(survey, answers);
  // Wyjście bez zmian nie cofa zatwierdzenia.
  if (dirty || approve) await saveSurveyAnswers(id, answers, approve, sectionId);
}
