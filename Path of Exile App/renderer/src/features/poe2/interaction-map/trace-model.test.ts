import assert from 'node:assert/strict';
import test from 'node:test';
import type { SkillRecord, ItemRecord, TreeNode } from '../theory-data.ts';
import type { MapConnection } from './model.ts';
import { buildTraceGraph, discoverTracePaths, shortestAssociationPaths, traceConnectionKey, traceDiagram, traceSkillKey } from './trace-model.ts';

function active(id: string, name: string): SkillRecord {
 return { id, name, kind: 'active', selectable: true, recommendedSupportIds: [],
  skillDefinitions: [{ id: id+'-grant', primary: true, types: ['Spell','Hit'], manuallyCasted: true, statSets: [] }] } as unknown as SkillRecord;
}
const first=active('first','First spell'), second=active('second','Second spell');
const item: ItemRecord={id:'item',name:'Spell item',explicit:[{text:'10% increased Spell Damage'}]};
const node: TreeNode={id:'node',name:'Spell notable',stats:['10% increased Spell Damage'],isNotable:true};
function connection(target: ItemRecord|TreeNode, branch: MapConnection['branch'], status='conditional'): MapConnection {
 return {id:'link-'+target.id,name:target.name??target.id,branch,target,status,sourceRecommended:false,linked:false,
 explanation:'Source modifier matches the selected hit.',conditions:['Condition to check'],evidence:[],sources:[{dataset:'Reference',recordId:target.id}]};
}
const itemEdge=connection(item,'item'), nodeEdge=connection(node,'passive');

test('two targets discover shared shortest associations through actual matching skills',()=>{
 const graph=buildTraceGraph(first,[itemEdge,nodeEdge],[first,second],['Spell','Hit']);
 const result=discoverTracePaths(graph,traceConnectionKey(itemEdge),traceConnectionKey(nodeEdge));
 assert.equal(result.documented.length,2);
 assert.equal(result.documented[0]?.steps.length,2);
 assert.equal(result.documented[0]?.steps[0]?.forward,false);
 assert.equal(result.documented[0]?.steps[1]?.forward,true);
 assert.ok(result.documented.some(path=>path.steps[0]?.edge.skill.id==='second'));
 const diagram=traceDiagram(result.documented[0]!);
 assert.deepEqual(diagram.nodes.map(row=>row.sourceId),['item','first','node']);
 assert.deepEqual(diagram.edges.map(row=>[row.from,row.to]),[['trace-2','trace-1'],['trace-2','trace-3']]);
});
test('direct trail retains direction with an independent longer alternate',()=>{
 const graph=buildTraceGraph(first,[itemEdge,nodeEdge],[first,second],['Spell','Hit']);
 const result=discoverTracePaths(graph,traceSkillKey(first),traceConnectionKey(itemEdge));
 assert.equal(result.documented[0]?.steps.length,1);
 assert.equal(result.documented[0]?.steps[0]?.forward,true);
 assert.ok(result.documented.some(path=>path.steps.length===3));
});
test('unverified saved links remain hypotheses and are excluded from documented paths',()=>{
 const unknown=connection({id:'unknown',name:'Unknown source'},'item','unverified');
 unknown.linked=true;
 const graph=buildTraceGraph(first,[unknown], [first], []);
 assert.deepEqual(shortestAssociationPaths(graph,traceSkillKey(first),traceConnectionKey(unknown)),[]);
 const found=discoverTracePaths(graph,traceSkillKey(first),traceConnectionKey(unknown));
 assert.equal(found.hypothesis[0]?.hypothesis,true);
 assert.match(traceDiagram(found.hypothesis[0]!).edges[0]!.label!,/Hypothesis/);
});
