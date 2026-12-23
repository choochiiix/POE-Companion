export type XPSnapshot = { id: string; at: number; level: number; percent?: number; xp?: number };
export type Pause = { start: number; end: number | null };
export type XPLog = { version: 1; snapshots: XPSnapshot[]; pauses: Pause[] };
export type XPPeriod = 'all' | '15m' | '1h' | '4h';
export const maxSnapshots = 400;
const maxPauses = 100;
export const xpStoragePrefix = 'poe-companion.play.xp-tracker.v1.poe2:';
const object = (value:unknown): value is Record<string,unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const time = (value:unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
const level = (value:unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
const percent = (value:unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
const xp = (value:unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const emptyXP = (): XPLog => ({version:1,snapshots:[],pauses:[]});

export function validateSnapshot(value:unknown): XPSnapshot {
  if (!object(value) || typeof value.id !== 'string' || !/^[\w-]{1,80}$/.test(value.id) || !time(value.at) || !level(value.level) || value.percent !== undefined && !percent(value.percent) || value.xp !== undefined && !xp(value.xp) || value.percent === undefined && value.xp === undefined) throw new TypeError('Enter a valid timestamp, level 1–100, and a percentage or total XP.');
  return {id:value.id,at:value.at,level:value.level,...(value.percent !== undefined ? {percent:value.percent as number}:{}),...(value.xp !== undefined ? {xp:value.xp as number}:{})};
}
export function parseXP(raw:string|null):XPLog {
  if (raw === null) return emptyXP();
  if (raw.length > 150_000) throw new TypeError('XP log exceeds its storage limit.');
  const value:unknown = JSON.parse(raw);
  if (!object(value) || value.version !== 1 || !Array.isArray(value.snapshots) || value.snapshots.length > maxSnapshots || !Array.isArray(value.pauses) || value.pauses.length > maxPauses) throw new TypeError('Invalid XP log.');
  const snapshots = value.snapshots.map(validateSnapshot).sort((a,b)=>a.at-b.at);
  if (new Set(snapshots.map(row=>row.id)).size !== snapshots.length || new Set(snapshots.map(row=>row.at)).size !== snapshots.length) throw new TypeError('Duplicate XP snapshots or timestamps.');
  let last = -1;
  const rawPauses = value.pauses;
  const pauses = rawPauses.map((row,index):Pause=>{
    if (!object(row) || !time(row.start) || row.start < last || row.end !== null && (!time(row.end) || row.end < row.start) || row.end === null && index !== rawPauses.length - 1) throw new TypeError('Invalid XP pause interval.');
    last = row.end ?? Infinity;
    return {start:row.start,end:row.end as number|null};
  });
  return {version:1,snapshots,pauses};
}
export function putSnapshot(log:XPLog,row:XPSnapshot) {
  const checked = validateSnapshot(row);
  const rows = log.snapshots.filter(snapshot=>snapshot.id !== checked.id);
  if (rows.length >= maxSnapshots) throw new TypeError('XP log holds up to 400 snapshots. Remove one first.');
  if (rows.some(snapshot=>snapshot.at===checked.at)) throw new TypeError('A snapshot already exists at this timestamp. Choose another time.');
  return {...log,snapshots:[...rows,checked].sort((a,b)=>a.at-b.at)};
}
export function removeSnapshot(log:XPLog,id:string) { return {...log,snapshots:log.snapshots.filter(row=>row.id!==id)}; }
export function paused(log:XPLog) { return log.pauses.at(-1)?.end===null; }
export function togglePause(log:XPLog,now:number):XPLog {
  if (!time(now)) throw new TypeError('Invalid clock time.');
  if (paused(log)) { const last=log.pauses.at(-1)!; return {...log,pauses:[...log.pauses.slice(0,-1),{start:last.start,end:Math.max(now,last.start)}]}; }
  if (log.pauses.length>=maxPauses) throw new TypeError('Pause history limit reached.');
  return {...log,pauses:[...log.pauses,{start:Math.max(now,log.pauses.at(-1)?.end??0),end:null}]};
}
export function activeMs(log:XPLog,start:number,end:number) {
  const excluded = log.pauses.reduce((sum,row)=>sum+Math.max(0,Math.min(end,row.end??end)-Math.max(start,row.start)),0);
  return Math.max(0,end-start-excluded);
}
const periodMs: Record<Exclude<XPPeriod,'all'>,number>={'15m':900000,'1h':3600000,'4h':14400000};
export function periodSnapshots(log:XPLog,period:XPPeriod) {
  const last=log.snapshots.at(-1);
  if (!last || period==='all') return log.snapshots;
  return log.snapshots.filter(row=>row.at>=last.at-periodMs[period]);
}
export function levelProgress(row:XPSnapshot) { return row.percent===undefined?null:row.level+row.percent/100; }

export function observedPace(log:XPLog,period:XPPeriod) {
  const rows=periodSnapshots(log,period), latest=rows.at(-1);
  const percentRows=rows.filter(row=>row.percent!==undefined), xpRows=rows.filter(row=>row.xp!==undefined);
  const a=percentRows[0], b=percentRows.at(-1);
  const progress=percentRows.length>=2&&a&&b? (levelProgress(b)??0)-(levelProgress(a)??0):null;
  const progressMinutes=a&&b?activeMs(log,a.at,b.at)/60000:0;
  const minutesPerLevel=progress!==null&&progress>0&&progressMinutes>0?progressMinutes/progress:null;
  const x=xpRows[0], y=xpRows.at(-1);
  const exactDelta=xpRows.length>=2&&x&&y&&x.xp!==undefined&&y.xp!==undefined?y.xp-x.xp:null;
  const xpHours=x&&y?activeMs(log,x.at,y.at)/3600000:0;
  const xpPerHour=exactDelta!==null&&xpHours>0?exactDelta/xpHours:null;
  const sameLevel: XPSnapshot[]=[];
  if(latest) for(let i=rows.length-1;i>=0;i--){const row=rows[i];if(row.level!==latest.level)break;if(row.percent!==undefined)sameLevel.unshift(row);}
  const start=sameLevel[0];
  const progressOnLevel=latest?.percent!==undefined&&start?.percent!==undefined?latest.percent-start.percent:null;
  const minutes=start&&latest?activeMs(log,start.at,latest.at)/60000:0;
  const eta=latest&&latest.level<100&&latest.percent!==undefined&&progressOnLevel!==null&&progressOnLevel>0&&minutes>0?(100-latest.percent)*minutes/progressOnLevel:null;
  return {rows,latest,progress,progressMinutes,minutesPerLevel,exactDelta,xpHours,xpPerHour,eta,sameLevelSamples:sameLevel.length,observedActive:rows.length>1?activeMs(log,rows[0].at,rows.at(-1)!.at):0};
}

export function xpTrend(rows:readonly XPSnapshot[],mode:'progress'|'xp') {
  const points=rows.flatMap(row=>{const value=mode==='xp'?row.xp??null:levelProgress(row);return value===null?[]:[{row,value}];});
  if(!points.length)return {points:[],min:0,max:1,start:0,end:1};
  const values=points.map(point=>point.value);
  const min=Math.min(...values), max=Math.max(...values);
  const start=points[0].row.at,end=points.at(-1)!.row.at;
  const span=max-min;
  const minY=span===0?min-0.5:min, maxY=span===0?max+0.5:max;
  return {points:points.map(point=>({...point,x:end===start?50:(point.row.at-start)/(end-start)*100,y:100-(point.value-minY)/(maxY-minY)*100})),min:minY,max:maxY,start,end};
}
