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
export function filterSnippet(rows:{name:string,level:number,priority:number}[]){
 return [...rows].sort((a,b)=>b.priority-a.priority).map(r=>{
 if(!/^[\p{L}0-9 '+-]+$/u.test(r.name)||!Number.isInteger(r.level)||r.level<1||r.level>100||![1,2,3].includes(r.priority))throw Error('Unsupported base or level.')
 return 'Show\n    BaseType == "'+r.name+'"\n    ItemLevel >= '+r.level+'\n    SetBorderColor '+['','110 180 255','95 235 175','255 190 85'][r.priority]
 }).join('\n\n')
}
export function marks(raw:string|null):Mark[]{
 const data=JSON.parse(raw??'[]')
 if(!Array.isArray(data)||data.length>200||data.some(m=>!m||typeof m.key!=='string'||m.key.length>512||typeof m.note!=='string'||m.note.length>500||![1,2,3].includes(m.priority)||!Number.isInteger(m.level)||m.level<1||m.level>100))throw Error('Invalid bookmarks or 200 bookmark limit reached.')
 return data
}
