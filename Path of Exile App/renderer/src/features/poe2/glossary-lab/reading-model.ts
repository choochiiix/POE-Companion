import type { SourceInfo } from '../theory-data.ts';
import type { ResearchRecord } from '../research/research-model.ts';

export type DeskRecord = ResearchRecord & { category:string; internal?:boolean; icon?:string|null; sourceRefs:SourceInfo[] };
export const isTerm = (record: ResearchRecord) => ['status','keyword','tag'].includes(record.kind);
const normal = (text:string) => text.trim().toLocaleLowerCase();
const escaped = (text:string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function glossaryIndex(records: DeskRecord[]) {
  const byId = new Map(records.map(record=>[record.id,record]));
  const labels = new Map<string, DeskRecord[]>();
  const identifiers = new Map<string, DeskRecord[]>();
  function add(map:Map<string,DeskRecord[]>, key:string, record:DeskRecord) {
    const normalized = normal(key);
    if (!normalized) return;
    const prior=map.get(normalized) ?? [];
    if (!prior.includes(record)) map.set(normalized,[...prior,record]);
  }
  for (const record of records.filter(isTerm)) {
    add(identifiers, record.id.replace(/^[^:]+:/,''), record);
    for (const label of [record.name,...record.aliases]) add(labels,label,record);
  }
  return {
    byId,
    resolve(label:string) {
      const explicit = byId.get(label);
      if (explicit && isTerm(explicit)) return explicit;
      const match = identifiers.get(normal(label)) ?? [];
      const keywords = match.filter(record=>record.id.startsWith('keyword:'));
      if (keywords.length===1) return keywords[0];
      if (match.length===1) return match[0];
      const alias = labels.get(normal(label)) ?? [];
      return !match.length && alias.length===1 ? alias[0] : undefined;
    },
  };
}
export type GlossaryIndex = ReturnType<typeof glossaryIndex>;
export type LinkedSegment = { text:string; target?:DeskRecord; token?:string; evidence?:'markup'|'linked-id' };

export function linkedText(text:string, record:DeskRecord, index:GlossaryIndex): LinkedSegment[] {
  const chunks: LinkedSegment[] = [];
  const related = record.relatedIds.map(id=>index.byId.get(id)).filter((target):target is DeskRecord=>!!target && isTerm(target));
  const spellings = new Map<string,DeskRecord>();
  const collisions = new Set<string>();
  for (const target of related) for (const name of [target.name,...target.aliases].filter(label=>label.length>=3 && !/[_:]/.test(label))) {
    const key=normal(name);
    if (spellings.has(key) && spellings.get(key)!==target) collisions.add(key);
    else spellings.set(key,target);
  }
  for (const key of collisions) spellings.delete(key);
  const terms = [...spellings.keys()].sort((a,b)=>b.length-a.length).map(escaped);
  const pattern = terms.length ? new RegExp('(?<![\\p{L}\\p{N}_])(?:'+terms.join('|')+')(?![\\p{L}\\p{N}_])','gui') : undefined;
  const plain = (value:string) => {
    let start=0;
    if (pattern) for (const match of value.matchAll(pattern)) {
      const position=match.index!;
      chunks.push({text:value.slice(start,position)});
      chunks.push({text:match[0],target:spellings.get(normal(match[0])),evidence:'linked-id'});
      start=position+match[0].length;
    }
    chunks.push({text:value.slice(start)});
  };
  let offset=0;
  for (const match of text.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) {
    const start=match.index!;
    plain(text.slice(offset,start));
    const target=index.resolve(match[1]!);
    chunks.push({text:match[2]||match[1]!,target,token:match[1],evidence:target?'markup':undefined});
    offset=start+match[0].length;
  }
  plain(text.slice(offset));
  return chunks.filter(chunk=>chunk.text);
}

export type Usage = { record:DeskRecord; line:string; kind:'markup'|'text'|'linked-id' };
export function findUsages(records:DeskRecord[], active:DeskRecord, phrase:string, index:GlossaryIndex) {
  const terms = (phrase.trim() ? [phrase.trim()] : [active.name,...active.aliases]).filter(term=>term.length>=2&&!/[_:]/.test(term)).sort((a,b)=>b.length-a.length);
  const pattern = terms.length ? new RegExp('(?<![\\p{L}\\p{N}_])(?:'+terms.map(escaped).join('|')+')(?![\\p{L}\\p{N}_])','iu') : undefined;
  const result:Usage[]=[];
  for (const record of records) {
    if (record.id===active.id) continue;
    for (const line of (record.referenceText ?? record.definition).split(/\n+/).filter(Boolean)) {
      const tokens=[...line.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)];
      const explicit=!phrase.trim() && tokens.some(token=>index.resolve(token[1]!)?.id===active.id);
      // Search the displayed literal text, preserving the raw line as evidence.
      const displayed=line.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g,'$1');
      if (explicit || pattern?.test(displayed)) {
        result.push({record,line,kind:explicit?'markup':!phrase.trim() && record.relatedIds.includes(active.id)?'linked-id':'text'});
        break;
      }
    }
  }
  return result.sort((a,b)=>Number(b.kind==='markup')-Number(a.kind==='markup') || Number(b.kind==='linked-id')-Number(a.kind==='linked-id') || a.record.name.localeCompare(b.record.name));
}
