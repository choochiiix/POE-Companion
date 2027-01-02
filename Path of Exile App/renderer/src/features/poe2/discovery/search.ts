export const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export function search<T extends {name:string,id:string,kind:string,index:string,key:string}>(rows:T[],raw:string, perKind = 8, total = 40){
 const q=normalize(raw),tokens=q.split(/\s+/)
 const groups=new Map<string,number>()
 return rows.filter(r=>tokens.every(t=>r.index.includes(t))).map(r=>{
 const name=normalize(r.name)
 return {r,score:q===name||q===normalize(r.id)?0:name.startsWith(q)?1:name.includes(q)?2:3}
 }).sort((a,b)=>a.score-b.score||a.r.name.localeCompare(b.r.name)||a.r.key.localeCompare(b.r.key)).flatMap(({r})=>{
 const n=groups.get(r.kind)??0;groups.set(r.kind,n+1);return n<perKind?[r]:[]
 }).slice(0,total)
}
export type Mark={key:string,note:string,level:number,priority:number}
export function marks(raw:string|null):Mark[]{
 const data=JSON.parse(raw??'[]')
 if(!Array.isArray(data)||data.length>200||data.some(m=>!m||typeof m.key!=='string'||m.key.length>512||typeof m.note!=='string'||m.note.length>500||![1,2,3].includes(m.priority)||!Number.isInteger(m.level)||m.level<1||m.level>100))throw Error('Invalid bookmarks or 200 bookmark limit reached.')
 return data
}

// Match the same folded text used for ranking, but slice the original spelling.
// Odd parts are matches. Limit each term to its first occurrence in a result.
export function matchParts(value: string, terms: string[], excerpt = false): string[] {
  if (!terms.length || !value) return [value];
  const text = value.trim();
  const folded = normalize(text);
  const ranges = terms.flatMap(term => {
    const start = term ? folded.indexOf(term) : -1;
    return start < 0 ? [] : [{ start, end: start + term.length }];
  }).sort((a, b) => a.start - b.start);
  if (!ranges.length) return [value];

  // Combining marks can shorten the index, and a decomposed syllable can expand it.
  const offsets: number[] = [];
  if (folded.length !== text.length) {
    for (const part of text.matchAll(/\P{M}\p{M}*/gu)) {
      const length = part[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().length;
      for (let i = 0; i < length; i++) offsets.push(part.index);
    }
    offsets.push(text.length);
  }

  const parts: string[] = [];
  let cursor = 0;
  for (const range of ranges) {
    const start = offsets[range.start] ?? range.start;
    const end = offsets[range.end] ?? range.end;
    if (parts.length && start <= cursor) {
      if (end > cursor) parts[parts.length - 1] += text.slice(cursor, end);
    } else {
      let before = text.slice(cursor, start);
      if (excerpt && !parts.length && before.length > 16) {
        const context = before.slice(-14).replace(/^\S*\s*/, '');
        before = '\u2026 ' + context;
      }
      parts.push(before, text.slice(start, end));
    }
    cursor = Math.max(cursor, end);
  }
  parts.push(text.slice(cursor));
  return parts;
}
