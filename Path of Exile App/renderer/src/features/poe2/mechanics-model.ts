import type { Poe2TreeData, TreeSnapshot } from './tree-types.ts';
import { allocationPath, allowedForBuild, indexTree, rootsFor, validateTreeSnapshot } from './tree-model.ts';

export type MechanicEdgeKind = 'generates' | 'consumes' | 'requires' | 'scales' | 'modifies' | 'prevents';
export type MechanicEdge = { from: string; to: string; kind: MechanicEdgeKind; evidence: 'modeled' | 'conditional' | 'reference'; condition?: string; note: string };
export type Mechanic = { id: string; name: string; summary: string; aliases: string[]; edges: MechanicEdge[] };

// Curated relationships are deliberately qualitative until the PoE2 evaluator models them.
export const mechanicCatalogVersion = 'poe2-mechanics-1';
export const mechanics: Mechanic[] = [
  { id:'ignite', name:'Ignite', summary:'Fire damage over time ailment. Hit scaling does not imply ignite damage scaling.', aliases:['ignite','burning'], edges:[
    {from:'fire-hit',to:'ignite',kind:'generates',evidence:'conditional',condition:'A fire hit must meet the ailment application rules.',note:'Fire hits can apply ignite.'},
    {from:'ignite',to:'ignite-damage',kind:'scales',evidence:'reference',condition:'Ignite damage modifiers and ailment rules apply.',note:'Ailment damage is distinct from hit damage.'}] },
  { id:'freeze', name:'Freeze / Chill', summary:'Cold damage can build freeze; frozen and chilled states have separate conditions.', aliases:['freeze','chill','frozen'], edges:[
    {from:'cold-hit',to:'freeze',kind:'generates',evidence:'conditional',condition:'Cold hit and freeze buildup requirements apply.',note:'Cold hits contribute freeze buildup.'},
    {from:'freeze',to:'frozen-enemy',kind:'requires',evidence:'conditional',condition:'The target must reach the freeze threshold.',note:'Frozen-enemy payoffs require a frozen target.'}] },
  { id:'critical-hits', name:'Critical hits', summary:'Critical strike chance and damage affect hits where the skill can critically strike.', aliases:['critical','crit'], edges:[{from:'critical-hits',to:'critical-damage',kind:'scales',evidence:'conditional',condition:'Skill and hit must be eligible to crit.',note:'Critical modifiers apply to eligible hits.'}] },
  { id:'spirit', name:'Spirit / Reservation', summary:'Spirit is a resource for persistent skills and reservations.', aliases:['spirit','reservation','reserved'], edges:[{from:'spirit',to:'persistent-skills',kind:'requires',evidence:'conditional',condition:'Available Spirit must cover reservation.',note:'Reservation competes for available Spirit.'}] },
  { id:'armour-break', name:'Armour break', summary:'Armour break changes enemy armour state; payoff depends on supported mechanics.', aliases:['armour break','armour is broken'], edges:[{from:'armour-break',to:'armour-break-payoff',kind:'modifies',evidence:'reference',condition:'Enemy must be sufficiently armour broken.',note:'Payoff details require mechanic-specific validation.'}] },
  { id:'es-recovery', name:'Energy Shield / Recovery', summary:'Energy Shield and recovery modifiers affect survivability; exact interactions depend on the recovery source.', aliases:['energy shield','recovery','es'], edges:[] },
  { id:'minions', name:'Minions', summary:'Minion skills and minion modifiers are distinct from player hit stats.', aliases:['minion','minions'], edges:[{from:'minion-skill',to:'minion-damage',kind:'scales',evidence:'conditional',condition:'Modifier must apply to minions.',note:'Player damage modifiers do not automatically apply to minions.'}] },
  { id:'poison', name:'Poison', summary:'Poison is a damage over time ailment; hit damage and poison damage are not interchangeable.', aliases:['poison','poisoned'], edges:[{from:'chaos-hit',to:'poison',kind:'generates',evidence:'conditional',condition:'Eligible hit and poison chance are required.',note:'Eligible hits may inflict poison.'}] },
  { id:'charges', name:'Charges', summary:'Charge generation, limits and spending are separate mechanics.', aliases:['charge','charges'], edges:[{from:'charge-generation',to:'charges',kind:'generates',evidence:'conditional',condition:'Generation trigger must occur and limit must allow a charge.',note:'Generation is limited by charge rules.'}] },
];

export type MechanicSource = { id: string; type: 'skill'|'item'|'passive'|'theory'; name: string; detail: string; evidence: 'candidate'|'reference'; condition?: string };
export function mechanicSources(mechanic: Mechanic, sources: Array<{id:string;type:MechanicSource['type'];name:string;detail:string}>): MechanicSource[] {
  const terms = [mechanic.name,...mechanic.aliases].map(value=>value.toLowerCase());
  return sources.filter(source => terms.some(term => `${source.name} ${source.detail}`.toLowerCase().includes(term)))
    .map(source=>({...source,evidence:'candidate',condition:'Text match only; verify the exact game rule and conditions.'}));
}

export type PathCandidate = { targetId:string; path:string[]; cost:number; category:'passive'|'ascendancy'; qualitative:boolean };
export function recommendTreePaths(data:Poe2TreeData, snapshot:TreeSnapshot, budget:number, limit=100): {paths:PathCandidate[]; evaluated:number; truncated:boolean; errors:string[]} {
  const nodes=indexTree(data,snapshot.className,undefined,snapshot.ascendancy), roots=rootsFor(data,snapshot.className,snapshot.ascendancy), selected=new Set(snapshot.allocatedNodeIds);
  const cls=data.classes.find(row=>row.name===snapshot.className);
  if(!cls) return {paths:[],evaluated:0,truncated:false,errors:['Selected class is unavailable in this tree snapshot.']};
  const ascId=cls.ascendancies.find(row=>row.name===snapshot.ascendancy)?.id??'';
  const errors=validateTreeSnapshot(snapshot,nodes,roots,cls.treeIndex,ascId);
  const cap=Math.max(0,Math.min(100,Math.floor(limit))), maxCost=Math.max(0,Math.min(10,Math.floor(budget)));
  const paths:PathCandidate[]=[];
  const shared=new Set([...roots,...[...selected].filter(id=>!snapshot.nodeWeaponSets[id]?.length)])
  const allowed=(n:ReturnType<typeof indexTree> extends Map<string,infer T>?T:never)=>n.type!=='masteryMarker'&&!snapshot.nodeWeaponSets[n.id]?.length&&allowedForBuild(n,cls.treeIndex,ascId)
  const frontier=[...shared], seen=new Set(frontier)
  for(let i=0;i<frontier.length&&paths.length<=cap;i++){
    const parent=frontier[i]
    for(const id of nodes.get(parent)?.links??[]){
    if(seen.has(id))continue
    seen.add(id)
    const node=nodes.get(id)
    if(!node||!allowed(node))continue
    if(selected.has(node.id)||node.type==='classStart'||node.type==='masteryMarker'||!allowedForBuild(node,cls.treeIndex,ascId)) continue;
    const category=node.ascendancyId?'ascendancy':'passive';
    const path=allocationPath(nodes,roots,shared,node.id,allowed);
    if(!path?.length)continue;const cost=path.filter(k=>!nodes.get(k)?.isFree).length;if(cost>maxCost)continue;frontier.push(id);
    paths.push({targetId:node.id,path,cost,category,qualitative:!!node.isKeystone});
  }
  }
  paths.sort((a,b)=>a.cost-b.cost||Number(a.qualitative)-Number(b.qualitative)||a.targetId.localeCompare(b.targetId));
  const candidates=paths.slice(0,cap);
  const legal=candidates.filter(candidate=>!validateTreeSnapshot({...snapshot,allocatedNodeIds:[...selected,...candidate.path]},nodes,roots,cls.treeIndex,ascId).length);
  return {paths:legal,evaluated:candidates.length,truncated:paths.length>cap,errors};
}

export function compareTreeSnapshots(left:TreeSnapshot,right:TreeSnapshot) {
  const a=new Set(left.allocatedNodeIds),b=new Set(right.allocatedNodeIds);
  const sameClass=left.className===right.className, sameAsc=sameClass&&left.ascendancy===right.ascendancy;
  return {compatible:sameAsc, added:[...b].filter(id=>!a.has(id)).sort(), removed:[...a].filter(id=>!b.has(id)).sort(), retained:[...a].filter(id=>b.has(id)).sort(), limitation:sameAsc?'':sameClass?'Ascendancy differs; allocation legality cannot be compared.':'Class differs; allocation legality cannot be compared.'};
}
