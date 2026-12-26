import type { SurveySession } from '../db/surveys';
import { exportPL } from '../i18n/surveyPL';
import { EXPORT_META_COLUMNS, buildColumns, scoreColumn, toCsv } from './csv';
import { answersJsonl } from './jsonl';
import { formatScore, scoreDetails, scoreKeys, scores } from './score';
import type { Answers, Survey } from './types';

export const formats = ['csv','jsonl','json','opis'] as const;
export type ExportFormat = typeof formats[number];
const labels = exportPL.columns;

export function exportScope(surveys:Survey[], sessions:SurveySession[], selected?:Survey) {
  const rows = selected ? sessions.filter(r=>r.surveyId===selected.id) : sessions;
  return {
    surveys: selected ? [selected] : surveys,
    rows,
    scans: rows.filter(r=>r.review).length,
    drafts: rows.filter(r=>!r.ready).length,
  };
}

/** Początek ID: TEL-1a2b3c4d albo SKAN-1a2b3c4d. */
export const shortId = (id:string) => id.split('-').slice(0,2).join('-');

/** Etykieta egzemplarza na liście: początek ID i imię z nazwiskiem albo kod z kartki. */
export function rowLabel(survey:Survey, r:{id:string;answers:Answers}) {
  const name = survey.sections.flatMap(s=>s.items).find(i=>i.type==='text' && /nazwisk/i.test(i.text));
  const value = (k?:string)=>{const v=k?r.answers[k]:undefined;return typeof v==='string'?v.trim():'';};
  return `${shortId(r.id)} – ${value(name?.id) || value(survey.participant.codeField) || 'bez kodu'}`;
}

/** Odpowiedzi potrzebne do brakujących wyników skal, jako „część / pytanie”. Brak w podskali jest też brakiem skali. */
export function missingForScores(s:Survey, answers:Answers) {
  const where = new Map(s.sections.flatMap(sec=>sec.items.map(i=>[i.id,{section:sec.id,text:`${sec.title} / ${i.text}`}])));
  return Object.entries(scoreDetails(s,answers)).filter(([,d])=>d.value===null && d.subscale===undefined)
    .map(([name,d])=>({name,missing:d.missing.map(k=>({id:k,...where.get(k)!}))}));
}

/** Jedna linia na ankietę bez wyniku którejś skali; szczegóły są w podsumowaniu ankiety. */
export function scoreProblems({surveys,rows}:ReturnType<typeof exportScope>) {
  const byId = new Map(surveys.map(s=>[s.id,s]));
  return rows.flatMap(r=>{
    const s = byId.get(r.surveyId);
    if (!s?.scales) return [];
    const gaps = missingForScores(s,r.answers);
    if (!gaps.length) return [];
    const count = new Set(gaps.flatMap(g=>g.missing.map(m=>m.id))).size;
    return [exportPL.missing(rowLabel(s,r), gaps.map(g=>g.name).join(', '), count)];
  });
}

/** Nazwa pliku z tytułu ankiety i daty, bez polskich znaków. */
export function exportName(title:string, when:Date, ext:string) {
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[łŁ]/g,'l')
    .replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40).toLowerCase() || 'ankiety';
  const p = (n:number)=>String(n).padStart(2,'0');
  return `${slug}-${when.getFullYear()}-${p(when.getMonth()+1)}-${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}${ext}`;
}

export function exportData({surveys,rows}:ReturnType<typeof exportScope>, format:ExportFormat) {
  const byId = new Map(surveys.map(s=>[s.id,s]));
  const ids = new Set<string>();
  for (const r of rows) {
    if (!byId.has(r.surveyId)) throw Error(`Brak definicji ankiety: ${r.surveyId}`);
    if (ids.has(r.id)) throw Error(`Powtórzone ID ankiety: ${r.id}`);
    ids.add(r.id);
  }
  const status = (r:SurveySession) => r.ready ? 'zatwierdzona' : 'szkic';
  if (format==='json' || format==='jsonl') {
    const lines = rows.map(r=>JSON.stringify({...JSON.parse(answersJsonl(byId.get(r.surveyId)!,[r])),status:status(r)}));
    return format==='json' ? `[${lines.join(',\n')}]` : lines.map(line=>line+'\n').join('');
  }

  const combined = surveys.length>1;
  // Wszystkie wyniki wiersza liczą się raz, nie osobno dla każdej kolumny wyniku.
  const rowScores = new WeakMap<Answers,Record<string,number|null>>();
  const scoresOf = (s:Survey,a:Answers) => rowScores.get(a) ?? rowScores.set(a,scores(s,a)).get(a)!;
  const columns = surveys.flatMap(s=>[
    ...buildColumns(s.sections,labels).map(c=>({...c, surveyId:s.id})),
    ...scoreKeys(s).map(({key,scale,subscale})=>({surveyId:s.id, name:scoreColumn(key),
      question:subscale===undefined?`Wynik skali ${scale}`:`Wynik podskali ${subscale} (skala ${scale})`,
      values:`${s.scales![scale].method}; puste = brak odpowiedzi potrzebnej do wyniku`,
      get:(a:Answers)=>formatScore(scoresOf(s,a)[key])})),
  ].map(c=>({...c, name:combined ? `${s.id}.${c.name}` : c.name})));
  const [ID,SURVEY,STATUS,CHANGED] = EXPORT_META_COLUMNS;
  const meta = [[ID,'ID ankiety','TEL-UUID lub SKAN-UUID']];
  if (combined) meta.push([SURVEY,'ID formatu ankiety',surveys.map(s=>s.id).join(' | ')]);
  meta.push([STATUS,'Status ankiety','zatwierdzona | szkic'],[CHANGED,'Ostatnia zmiana','data i godzina UTC (ISO 8601)']);
  if (format==='opis') return toCsv([
    [labels.column,labels.question,labels.values], ...meta,
    ...columns.map(c=>[c.name,c.question,c.values]),
  ]);
  return toCsv([
    [...meta.map(m=>m[0]), ...columns.map(c=>c.name)],
    ...rows.map(r=>[
      r.id, ...(combined ? [r.surveyId] : []), status(r), r.updatedAt,
      ...columns.map(c=>c.surveyId===r.surveyId ? c.get(r.answers) : ''),
    ]),
  ]);
}
