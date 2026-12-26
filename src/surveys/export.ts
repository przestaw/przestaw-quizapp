import type { SurveySession } from '../db/surveys';
import { exportPL } from '../i18n/surveyPL';
import { dayKey } from '../user/srs';
import { EXPORT_META_COLUMNS, buildColumns, scoreColumn, toCsv } from './csv';
import { shortHash } from './definition';
import { answersJsonl } from './jsonl';
import { formatScore, scoreDetails, scoreKeys, scores } from './score';
import type { Answers, Survey } from './types';

export const formats = ['csv','jsonl','json','opis'] as const;
export type ExportFormat = typeof formats[number];
const labels = exportPL.columns;

export function exportScope(surveys:Survey[], sessions:SurveySession[], selected?:Survey) {
  const all = selected ? sessions.filter(r=>r.surveyId===selected.id) : sessions;
  const byId = new Map(surveys.map(s=>[s.id,s]));
  const skipped = all.flatMap(r=>{const s=byId.get(r.surveyId);return s?splitExportable(s,[r]).skipped:[];});
  const rows = all.filter(r=>!skipped.some(x=>x.id===r.id));
  return {
    surveys: selected ? [selected] : surveys,
    rows,
    skipped,
    scans: rows.filter(r=>r.review).length,
    drafts: rows.filter(r=>!r.ready).length,
  };
}

/**
 * Ankieta bez odpowiedzi na widoczne pytanie punktowane nie trafia do eksportu: wynik skali byłby pusty.
 * Pozostałe eksportują się; `skipped` podaje pominięte z powodem do pokazania na ekranie.
 */
export function splitExportable<T extends {id:string;surveyId:string;answers:Answers}>(survey:Survey, sessions:T[]) {
  const ok:T[] = [];
  const skipped:{id:string;code:string;reason:string}[] = [];
  for (const r of sessions.filter(r=>r.surveyId===survey.id)) {
    const gaps = survey.scales ? missingForScores(survey,r.answers) : [];
    if (!gaps.length) { ok.push(r); continue; }
    const count = new Set(gaps.flatMap(g=>g.missing.map(m=>m.id))).size;
    const code = String(r.answers[survey.participant.codeField] ?? '').trim();
    skipped.push({id:r.id, code, reason:exportPL.missing(rowLabel(survey,r), gaps.map(g=>g.name).join(', '), count)});
  }
  return {ok, skipped};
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
  const where = new Map(s.sections.flatMap(sec=>sec.items.map((item,index)=>[item.id,{sec,item,index}] as const)));
  const describe = (id:string) => {
    const {sec,item,index}=where.get(id)!;
    const repeated=sec.items.some(other=>other.id!==id && other.text===item.text);
    const parts=[`${s.sections.indexOf(sec)+1}. ${sec.title}`];
    if (repeated) {
      const parent=item.showIf ? where.get(item.showIf.id)?.item : sec.items.slice(0,index).reverse().find(q=>q.type==='note' || q.type==='heading');
      if (parent) parts.push(parent.text);
      parts.push(`poz. ${index+1}`);
    }
    return {id,section:sec.id,text:[...parts,item.text].join(' / ')};
  };
  return Object.entries(scoreDetails(s,answers)).filter(([,d])=>d.missing.length>0 && d.subscale===undefined)
    .map(([name,d])=>({name,missing:d.missing.map(describe)}));
}

/** Jedna linia na pominiętą ankietę; szczegóły są w podsumowaniu ankiety. */
export function scoreProblems({skipped}:ReturnType<typeof exportScope>) {
  return skipped.map(x=>x.reason);
}

/** Nazwa pliku z tytułu ankiety i daty, bez polskich znaków. */
export function exportName(title:string, when:Date, suffix:string) {
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[łŁ]/g,'l')
    .replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase();
  const name = slug && slug.length<=64 ? slug : `${slug.slice(0,55).replace(/-$/,'') || 'ankiety'}-${shortHash(title)}`;
  return `${dayKey(when)}-${name}${suffix}`;
}

export function availableExportName(name:string, used:Set<string>) {
  const dot=name.lastIndexOf('.');
  if (dot<1) throw Error('Brak rozszerzenia pliku eksportu.');
  let candidate=name;
  for (let n=2;used.has(candidate.toLowerCase());n++) candidate=`${name.slice(0,dot)}-${n}${name.slice(dot)}`;
  used.add(candidate.toLowerCase());
  return candidate;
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
      values:`${s.scales![scale].method}${subscale===undefined&&s.scales![scale].total==='subscales'?exportPL.totalFromSubscales:''}; puste = brak odpowiedzi potrzebnej do wyniku`,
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
