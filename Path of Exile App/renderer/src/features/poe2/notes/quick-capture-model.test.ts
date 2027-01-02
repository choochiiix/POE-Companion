import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureTagChoices, captureTags, prepareQuickCapture } from './quick-capture-model.ts';
import { notebookTags, tagsOf } from './indexing.ts';
import type { Note } from './types.ts';

const build={kind:'build' as const,sourceId:'working',title:'Working Character'};
const note=(id:string,body:string):Note=>({id,title:'Old '+id,body,links:[],created:1,updated:2,starred:false});

test('quick capture appends to fresh unsaved note content and preserves active note and build association',()=>{
  const active=note('active','Current editor draft');
  const destination={...note('journal','Unsaved journal edit'),buildId:'another-build'};
  const original={notes:[active,destination],activeId:active.id};
  const result=prepareQuickCapture(original,{destination:'append:journal',title:'',body:'Check maps',tags:'#mapping',task:true,build},5);
  assert.equal(result.notebook.activeId,'active');
  assert.deepEqual(result.notebook.notes[0],active);
  assert.match(result.note.body,/^Unsaved journal edit\n\n- \[ \] Check maps/);
  assert.match(result.note.body,/\[\[Working Character\]\]/);
  assert.equal(result.note.buildId,'another-build');
  assert.equal(original.notes[1].body,'Unsaved journal edit');
});

test('fresh build journal includes a real source link and valid tags',()=>{
  const original={notes:[],activeId:''};
  const result=prepareQuickCapture(original,{destination:'journal',title:'',body:'Test boss\nReview mana',tags:'gear, #next',task:true,build},10,()=> 'fresh');
  assert.equal(result.notebook.activeId,'fresh');
  assert.equal(result.note.buildId,build.sourceId);
  assert.deepEqual(result.note.links.map(link=>[link.kind,link.sourceId]),[['build',build.sourceId]]);
  assert.deepEqual(new Set(tagsOf(result.note)),new Set(['build-journal','gear','next']));
  assert.match(result.note.body,/- \[ \] Test boss\n- \[ \] Review mana/);
  assert.throws(()=>prepareQuickCapture(original,{destination:'new',title:'',body:'Idea',tags:'bad/tag',task:false}),/Tags use/);
  assert.throws(()=>prepareQuickCapture(original,{destination:'append:missing',title:'',body:'Idea',tags:'',task:false}),/no longer available/);
});

test('popular tags count notes and toggle without duplicating manually entered tags',()=>{
  const tags=notebookTags([note('one','#map #map #boss'),note('two','#map #gear')]);
  assert.deepEqual(tags,[['map',2],['boss',1],['gear',1]]);
  const [map,boss]=captureTagChoices('map, #map #maps',tags);
  assert.equal(map.selected,true);
  assert.equal(map.next,'#maps');
  assert.equal(boss.selected,false);
  assert.deepEqual(captureTags(boss.next),['map','maps','boss']);
  assert.equal(captureTagChoices('',tags)[0].next,'#map');
});
