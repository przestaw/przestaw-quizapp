import { fieldsPL } from '../i18n/surveyPL';
import { parseSurvey, SURVEY_FORMAT_VERSION } from './validate';
import type { ChoiceItem, Item, ItemScore, Scale, Section, ShowIf, SurveyOption } from './types';

function object(value: unknown): Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Oczekiwano obiektu w definicji ankiety.');
  return value as Record<string,unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw Error('Pusty tekst w definicji ankiety.');
  return value.trim();
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value) || !value.length) throw Error('Brakuje elementów ankiety.');
  return value;
}
function options(q: Record<string,unknown>, withInput: boolean): SurveyOption[] {
  const labels = list(q.odpowiedzi).map(text);
  const excluded = q['wyklucza inne'] === undefined ? [] : list(q['wyklucza inne']).map(text);
  if (new Set(labels).size !== labels.length || excluded.some(x=>!labels.includes(x)))
    throw Error(`Sprawdź warianty odpowiedzi: ${q.pytanie}`);
  const prompts = new Map<string,string>();
  if (withInput) {
    const raw = q['free-form'];
    for (const prompt of (Array.isArray(raw) ? list(raw) : [raw]).map(text)) {
      const matches = labels.filter(s=>prompt.startsWith(`${s}:`));
      if (matches.length !== 1 || prompts.has(matches[0])) throw Error(`Niejednoznaczny dopisek: ${prompt}`);
      prompts.set(matches[0],text(prompt.slice(matches[0].length+1)));
    }
  }
  return labels.map((label,i)=>({
    id:`o${i+1}`, text:label, exclusive:excluded.includes(label),
    ...(prompts.has(label) ? {input:{label:prompts.get(label)!}} : {}),
  }));
}

export function shortHash(data:string) {
  let hash = 2166136261;
  for (let i=0;i<data.length;i++) hash = Math.imul(hash ^ data.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
}

// Zmiana definicji bez jawnych identyfikatorów tworzy osobny format, nie zmienia dawnych odpowiedzi.
function definitionId(raw: unknown) {
  const data = JSON.stringify(raw);
  return `form-${shortHash(data)}-${data.length}`;
}

export function normalizeDefinition(raw: unknown) {
  const root=object(raw);
  if (!(fieldsPL.parts in root)) return raw;
  const title=text(root.ankieta);
  let sex:ChoiceItem|undefined;
  const sections:Section[]=list(root[fieldsPL.parts]).map((part,index)=>{
    const s=object(part);
    const id=`s${index+1}`;
    const items:Item[]=[];
    function append(value:unknown,key:string,condition?:ShowIf) {
      const q=object(value);
      if ('informacja' in q) {
        items.push({id:key,type:'note',text:text(q.informacja),showIf:condition});
        return;
      }
      if ('tylko dla' in q) {
        const group=text(q['tylko dla']);
        const code=group==='kobiet'?'K':group===fieldsPL.men?'M':null;
        const selected=sex?.options.find(o=>o.text===code);
        if (!selected || !sex || condition) throw Error(`Niejednoznaczny warunek: ${group}`);
        condition={id:sex.id,is:selected.id};
      }
      const base={id:key,text:text(q.pytanie),optional:q[fieldsPL.optional]===true,showIf:condition};
      const kind=text(q.typ);
      if (!('skala' in q) && ('punkty' in q || 'para' in q || 'podskala' in q)) throw Error(`Punkty bez skali: ${base.text}`);
      const score:ItemScore|undefined='skala' in q ? {scale:text(q.skala),points:list(q.punkty) as number[],
        ...(q.podskala===undefined?{}:{subscale:text(q.podskala)}),
        ...(q.para===undefined?{}:{pair:text(q.para)}),
        // Pytanie dla drugiej płci nie liczy się do wyniku; ukryte przez odpowiedź pacjenta daje 0.
        ...('tylko dla' in q?{whenHidden:'skip' as const}:{})} : undefined;
      if (score && kind!=='single-selection' && kind!=='single-selection-with-free-form') throw Error(`Punkty są możliwe tylko w pytaniu jednokrotnego wyboru: ${base.text}`);
      if (kind==='table') {
        if (typeof q.wiersze!=='number') throw Error(`Brak liczby wierszy: ${base.text}`);
        items.push({...base,type:'table',rows:q.wiersze,columns:list(q.kolumny).map((value,i)=>({id:`c${i+1}`,label:text(value)}))});
      } else if (kind==='free-form'||kind==='number'||kind==='date') {
        items.push({...base,type:kind==='free-form'?'text':kind,unit:q.jednostka===undefined?undefined:text(q.jednostka)});
      } else if (/^(single|multi)-selection(-with-free-form)?$/.test(kind)) {
        const item:ChoiceItem={...base,type:kind.startsWith('multi')?'multi':'single',
          options:options(q,kind.endsWith('-with-free-form')),...(score?{score}:{})};
        items.push(item);
        if (item.type==='single' && item.options.length===2 && ['K','M'].every(c=>item.options.some(o=>o.text===c))) sex=item;
        if (fieldsPL.ifYes in q) {
          const yes=item.options.find(o=>o.text.toLowerCase()==='tak');
          if (condition || !yes || item.type!=='single') throw Error(`Nieprawidłowy warunek: ${base.text}`);
          list(q[fieldsPL.ifYes]).forEach((child,i)=>append(child,`${key}p${i+1}`,{id:key,is:yes.id}));
        }
      } else throw Error(`Nieznany typ pytania: ${kind}`);
    }
    if (index===0) {
      items.push({id:'participant',type:'text',text:'Kod uczestnika'});
      if (root.instrukcja!==undefined) items.push({id:'instruction',type:'note',text:text(root.instrukcja)});
    }
    list(s.pytania).forEach((q,i)=>append(q,`${id}q${i+1}`));
    return {id,title:text(s[fieldsPL.title]),survey:s.kwestionariusz===undefined?title:text(s.kwestionariusz),items};
  });
  // „podskale”: kolejność podskal; „wynik”: „z pytań” (domyślnie) albo „z podskal”.
  const scales:Record<string,Scale>|undefined=root.skale===undefined?undefined:
    Object.fromEntries(Object.entries(object(root.skale)).map(([name,raw])=>{
      const s=object(raw);
      const total=s.wynik===undefined?undefined:fieldsPL.totalFrom[text(s.wynik)];
      if (s.wynik!==undefined && !total) throw Error(`Nieznany sposób wyniku skali ${name}: ${text(s.wynik)}`);
      return [name,{method:text(s.metoda),...(s.podskale===undefined?{}:{subscales:list(s.podskale).map(text)}),...(total?{total}:{})}];
    }));
  // Bez dateField: format nie mówi, która data to dzień wypełnienia, więc każda data czeka na wybór z kalendarza.
  const normalized={format:'przestaw-survey',version:SURVEY_FORMAT_VERSION,id:definitionId(root),revision:'1',title,
    participant:{codeField:'participant',codePrefix:'P',codeDigits:4,carryOver:[]},sections,...(scales?{scales}:{})};
  parseSurvey(normalized);
  return normalized;
}

export function creatorItem(index: number, type: 'text' | 'number' | 'single' | 'multi', prompt: string, options: string[]): Item {
  const base = { id: `q${index + 1}`, text: prompt.trim() };
  return type === 'single' || type === 'multi'
    ? { ...base, type, options: options.map((value, i) => ({ id: String(i + 1), text: value })) }
    : { ...base, type, multiline: type === 'text' };
}

export function creatorDefinition(title: string, items: Item[]) {
  return {
    format: 'przestaw-survey', version: 1, id: `survey-${Date.now()}`, title: title.trim(), revision: '1',
    participant: { codeField: 'kod', codePrefix: 'P', codeDigits: 4, carryOver: [] },
    sections: [{ id: 'main', survey: title, title, items: [{ id: 'kod', type: 'text', text: 'Kod uczestnika' }, ...items] }],
  };
}
