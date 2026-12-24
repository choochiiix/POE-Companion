import assert from 'node:assert/strict';
import test from 'node:test';
import { dossierProperties, levelBreakpoints, qualityBreakpoints } from './dossier-model.ts';
import type { SkillStatSet } from '../skills-types.ts';
const set:SkillStatSet={id:'exact',label:'Exact',
 levels:[{level:1,costs:{mana:5},statLines:[],valuesById:{untranslated:2}},
 {level:2,costs:{mana:6},statLines:[],valuesById:{untranslated:3}},
 {level:3,costs:{mana:6},statLines:[],valuesById:{}},
 {level:4,costs:{mana:6},statLines:[],valuesById:{untranslated:5}}],
 qualityLines:[{text:'{bonus}% bonus',valuesById:{bonus:500},sourceIds:['bonus']}],alternateQualityLines:[]};
test('native property remains raw, gap suppresses delta and quality breakpoints use canonical display rounding',()=>{
 const series=dossierProperties(set).find(row=>row.id==='raw:untranslated')!;
 const rows=levelBreakpoints(series);
 assert.deepEqual(rows.map(row=>row.value),[2,3,null,5]);
 assert.deepEqual(rows.map(row=>row.delta),[null,1,null,null]);
 assert.deepEqual(rows.map(row=>row.change),['First recorded','Changed','Missing','First recorded']);
 const quality=qualityBreakpoints(set,set.levels[0],6)[0];
 assert.deepEqual(quality.changes.map(row=>row.quality),[0,2,4,6]);
 assert.equal(quality.changes.at(-1)?.text,'3% bonus');
});
