import {makeItemInstance} from '../items-model.ts'
import type {ItemCatalogData,ItemModLine} from '../items-types.ts'
import {parsePoe2StatLine} from '../calculations-adapter.ts'

export function parseItem(raw:string,data:ItemCatalogData){
 if(raw.length>16000||raw.includes('\0'))throw Error('Use English item text up to 16,000 characters.')
 const [header,...parts]=raw.trim().split(/\r?\n-{5,}\s*(?:\r?\n|$)/)
 const lines=header.replace(/^Item Class: [^\n]+\n/,'').split(/\r?\n/).map(s=>s.trim())
 const rarity=lines.shift()?.match(/^Rarity: (Normal|Magic|Rare|Unique)$/)?.[1]
 if(!rarity||!parts.length||!lines[0]||lines.length>2||(lines.length===2&&lines[0]===lines[1]))throw Error('Expected Rarity, item name and a separator.')
 const base=lines.at(-1)!
 const matches=rarity==='Unique'?data.uniques.filter(i=>i.name===lines[0]&&i.baseType===base):data.bases.filter(i=>i.name===base||rarity==='Magic'&&(' '+base+' ').includes(' '+i.name+' '))
 if(matches.length!==1||!matches[0].allowedSlots.length||!matches[0].baseId)throw Error('Unknown or ambiguous base. Include the exact base name on its own line.')
 const record=matches[0],requirements={...record.requirements}
 const implicit:ItemModLine[]=[],explicit:ItemModLine[]=[],unknown:string[]=[]
 let itemLevel:number|undefined
 const all=parts.flatMap(part=>part.split(/\r?\n/)).map(s=>s.trim()).filter(Boolean)
 if(all.length>100||all.some(l=>l.length>1000))throw Error('Too many or oversized lines.')
 for(const line of all){
 const level=/^Item Level: (\d{1,3})$/.exec(line)
 if(level){if(itemLevel!==undefined||+level[1]>100)throw Error('Invalid item level.');itemLevel=+level[1];continue}
 if(line==='Requirements:')continue
 const req=/^(Level|Str|Int|Dex): (\d{1,3})$/.exec(line)
 if(req){const k=({Level:'level',Str:'strength',Int:'intelligence',Dex:'dexterity'} as const)[req[1] as 'Level'];requirements[k]=Math.max(requirements[k],+req[2]);continue}
 const text=line.replace(/ \((implicit|fractured)\)$/,'')
 const fixedImplicit=line.endsWith(' (implicit)')&&record.implicit.find(row=>row.text===text&&row.stats.length>0&&
   row.stats.every(stat=>stat.min!==null&&stat.min===stat.max))
 if(fixedImplicit&&!implicit.some(row=>row.id===fixedImplicit.id)){implicit.push(structuredClone(fixedImplicit));continue}
 const mods=parsePoe2StatLine(text,'paste')
 if(!mods.length||/damage|speed|armour|evasion|energy shield|critical/i.test(text)||mods.some(m=>Math.abs(m.value)>10000)){unknown.push(line);continue}
 const dest=line.endsWith('(implicit)')?implicit:explicit
 dest.push({id:'clipboard:'+all.indexOf(line)+':'+dest.length,text,stats:[],source:line})
 }
 const instance={...makeItemInstance(record),baseId:record.baseId,name:lines[0],rarity,requirements,implicit,explicit,modifiers:[...implicit,...explicit],
 variant:'Clipboard · rolls only',variantId:'',clipboardText:raw,unresolvedLines:unknown,...(itemLevel===undefined?{}:{itemLevel})}
 return {instance,unknown,slots:record.allowedSlots,record}
}
