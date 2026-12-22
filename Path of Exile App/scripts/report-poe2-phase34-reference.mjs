import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseline, catalog, evidence, hash, root } from './poe2-phase34-evidence.mjs';
import { adaptPoe2Build } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { actionLimits } from '../calculation-engine/poe2/action-limits.ts';

const pins = {
  dex: 'dc44a042b5979f89d3c7fc791000324af0cbb4578d2c45d34e334b3f509559e1',
  int: '3b56617bca91bb4b656bd8db25e9ed1bdd53cc8828cf2c8cfe214b06b0f5c666',
  str: '038f31f8e3b7d2d8506d742900a4aa62391d48116c259bd154703efb5f18b1ee',
};
const files = {};
for (const [attribute, digest] of Object.entries(pins)) {
  const file = readFileSync(root + 'data-sources/poe2/skills/pob2/act_' + attribute + '.lua');
  assert.equal(hash(file), digest);
  files[attribute] = file.toString('utf8').split(/\r?\n/);
}
const data = { skills: catalog('skills/data'), characters: catalog('character/classes') };
const results = [];
function compare(setId, attribute, lineNumber, stat, operation, quality = 0, scale = 1) {
  const lines = files[attribute];
  const grant = lines.slice(0, lineNumber).findLast(l => l.startsWith('skills['));
  assert.equal(grant, 'skills["' + setId + '"] = {');
  const match = /^\s*\{ "([^"]+)", ([-\d.]+)[, ]/.exec(lines[lineNumber - 1]);
  assert.equal(match?.[1], stat);
  const gem = data.skills.gems.find(g => g.grantIds.includes(setId));
  const def = gem.skillDefinitions.find(d => d.statSets.some(s => s.id === setId));
  const input = adaptPoe2Build({ className: 'Warrior', level: 10, weaponSets: { 1: { 'main-hand': {
    weapon: { physicalDamageMin: 100, physicalDamageMax: 200, attackTimeMs: 1000, baseCritChance: 5 }
  } } }, poe2Skills: [{ skillId: gem.id, skillDefinitionId: def.id, statSetId: setId, level: 1, quality,
    selected: true, enabled: true, supports: [] }] }, data);
  const expected = Number(match[2]) * scale;
  const actual = operation(input, input.reservationGroups[0].component);
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected));
  results.push({ setId, file: 'act_' + attribute + '.lua', lineNumber, stat, level: 1, quality,
    scale, expected, actual, delta: actual - expected, tolerance: 0 });
}
const hit = 'active_skill_damage_+%_final_vs_immobilised_enemies';
const trace = input => input.sources.flatMap(s => s.modifiers).find(m => m.hitTrace).hitTrace;
compare('SiegeCascadePlayer','str',12654,hit,i => trace(i).percent);
compare('SiegeCascadePlayer','str',12583,hit,i => trace(i).terms.find(t => t.section === 'quality').percent,20,20);
compare('FlashGrenadePlayer','str',5788,'base_skill_detonation_time',i =>
  i.componentTiming.terms.find(t => t.id === 'base_skill_detonation_time').rawMs);
for (const [element, line] of [['fire',6955],['lightning',6956]])
  compare('ShatteringSpitePlayer','dex',line,'active_skill_base_physical_damage_%_to_convert_to_' + element,
    i => i.skill.intrinsicPhysicalSplits.find(p => p.destination === element).percent);
for (const [id,life,perCast] of [['RagingSpiritsPlayer',17105,17108],['SpiritsOfSoleraiPlayer',32525,32528]]) {
  compare(id,'int',life,'base_skill_effect_duration',(_,c) => c.lifetimeMs);
  compare(id,'int',perCast,'skill_raging_spirits_max_per_action',(_,c) => c.perCast);
}
compare('RagingSpiritsPlayer','int',17103,'base_number_of_raging_spirits_allowed',(_,c) => c.limit);
compare('RagingSpiritsPlayer','int',17046,'base_number_of_raging_spirits_allowed',(_,c) => c.qualityBonus,20,20);
const onBlock = 'cast_on_block_gain_X_centienergy_on_block';
compare('MetaCastOnBlockPlayer','str',2324,onBlock,(_,c) => c.trigger.baseCenti);
compare('MetaCastOnBlockPlayer','str',2270,onBlock,(_,c) => c.trigger.qualityCenti,20,20);
compare('FlameblastPlayer','int',9087,'charged_blast_spell_damage_+%_final_per_stack',i => i.effectWindow.source.morePerStage);
compare('FlameblastPlayer','int',9088,'vaal_flameblast_radius_+_per_stage',i => i.effectWindow.source.radiusDm);
compare('FlameblastPlayer','int',9089,'flameblast_maximum_stages',i => i.effectWindow.source.maxStages);
compare('ContagionPlayer','int',4021,'base_skill_effect_duration',i => i.effectWindow.source.durationMs);
compare('ContagionPlayer','int',4023,'contagion_spread_magnitude_+%_final',i => i.effectWindow.source.spreadMore);
compare('ContagionPlayer','int',4024,'contagion_maximum_spread_magnitude_+%_final',i => i.effectWindow.source.maximumMore);
// The export stores values in its own stats order. Read that order anew
// instead of reusing RePoE column numbers, especially for the shield.
for (const [setId, qualityLine, statLine] of [
  ['ArmourBreakerPlayer',806,868],
  ['ArmourPiercingBoltsPlayer',8461,8530],
  ['ResonatingShieldPlayer',15895,15967],
]) {
  const lines = files.str;
  const stat = 'apply_X_armour_break_on_hit';
  assert.equal(lines[statLine - 1].trim(), '"' + stat + '",');
  const qualityId = setId === 'ArmourBreakerPlayer' ? 'armour_breaker_armour_break_amount_+%_final' : 'armour_break_amount_+%';
  compare(setId,'str',qualityLine,qualityId,i => i.armourBreak.increased + i.armourBreak.more,20,20);
  const column = statLine - 2 - lines.lastIndexOf('\t\t\tstats = {',statLine - 1);
  assert.ok(column >= 0 && column < 10);
  const start = lines.indexOf('\t\t\tlevels = {',statLine);
  assert.ok(start > statLine && start - statLine < 40);
  const gem = data.skills.gems.find(g => g.grantIds.includes(setId));
  const def = gem.skillDefinitions.find(d => d.statSets.some(s => s.id === setId));
  const set = def.statSets.find(s => s.id === setId);
  for (const {level} of set.levels) {
    const lineNumber = start + level + 1;
    const values = lines[lineNumber-1].trim().split(', statInterpolation = ')[0];
    const prefix = '[' + level + '] = { ';
    assert.ok(values.startsWith(prefix));
    const expected = Number(values.slice(prefix.length).split(', ')[column]);
    const input = adaptPoe2Build({ className:'Warrior', level:100, poe2Skills:[{ selected:true, enabled:true,
      skillId:gem.id, skillDefinitionId:def.id, statSetId:setId, level, quality:0, supports:[] }] },data);
    const actual = input.armourBreak.base;
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected));
    results.push({setId,file:'act_str.lua',lineNumber,stat,level,quality:0,scale:1,
      expected,actual,delta:actual-expected,tolerance:0});
  }
}
const originalCount = results.length;
assert.equal(hash(readFileSync(root + 'data-sources/poe2/skills/raw/skills.json')),
  baseline.snapshot['data-sources/poe2/skills/raw/skills.json']);
// Match declaration, exact stat-set ordinal and exact stat within the same
// constantStats block. Bare stat names in 'stats' have no comparable numeric
// literal here. Check them against the pinned implicit field instead.
const index = new Map();
for (const [attribute, lines] of Object.entries(files)) {
  let grant, ordinal, section, sets;
  for (const [i, line] of lines.entries()) {
    const match = /^skills\["([^"]+)"\] = \{$/.exec(line);
    if (match) { grant = match[1]; sets = false; ordinal = section = undefined; }
    if (line === '\tstatSets = {') sets = true;
    if (!sets) continue;
    const start = /^\t\t\[(\d+)\] = \{$/.exec(line);
    if (start) ordinal = Number(start[1]);
    if (line === '\t\t\tconstantStats = {') section = 'constant';
    if (line === '\t\t\tstats = {') section = 'flags';
    if (line === '\t\t\t},') section = undefined;
    if (line === '\t},') sets = false;
    if (!ordinal || !section || !grant) continue;
    const entry = section === 'constant' ? /^\t\t\t\t\{ "([^"]+)", ([-\d.]+) \},$/.exec(line)
      : /^\t\t\t\t"([^"]+)",$/.exec(line);
    if (!entry) continue;
    const key = JSON.stringify([grant,ordinal,entry[1]]);
    if (!index.has(key)) index.set(key,[]);
    index.get(key).push({file:'act_' + attribute + '.lua',lineNumber:i + 1,section,
      expected:entry[2] === undefined ? null : Number(entry[2])});
  }
}
const raw = JSON.parse(readFileSync(root + 'data-sources/poe2/skills/raw/skills.json','utf8'));
const missing = [], flags = [];
let actions = 0;
for (const gem of data.skills.gems) {
  if (gem.gemType !== 'active') continue;
  for (const def of gem.skillDefinitions) for (const [position,set] of def.statSets.entries()) {
    const level = set.levels[0];
    const terms = actionLimits(set, level);
    if (!terms.length) continue;
    const owners = gem.grantIds.filter(id => raw[id]?.active_skill?.id === def.id &&
      raw[id]?.stat_sets[position]?.id === set.id);
    assert.equal(owners.length,1,set.id);
    const grant = owners[0], ordinal = position + 1;
    const input = adaptPoe2Build({ className:'Warrior', level: 90, poe2Skills: [{ skillId:gem.id,
      skillDefinitionId:def.id, statSetId:set.id, level:level.level, quality:0, selected:true,
      enabled:true, supports:[] }] },data);
    assert.deepEqual(input.actionLimits?.terms, terms, set.id);
    for (const term of terms) {
      const key = JSON.stringify([grant,ordinal,term.id]);
      const candidates = index.get(key) ?? [];
      const context = {grant, ordinal, setId:set.id, stat:term.id, level:level.level, quality:0,
        operation:term.operation, unit:term.unit};
      const sources = raw[grant].stat_sets[position].static.stats.filter(s => s.id === term.id);
      assert.equal(sources.length,1,key);
      assert.equal(sources[0].value,term.raw,key);
      if (term.unit === 'flag') assert.equal(sources[0].type, 'implicit', key);
      actions++;
      if (candidates.length !== 1) {
        missing.push({ ...context, reason:candidates.length ? 'ambiguous' : 'no matching export' });
        continue;
      }
      const row = candidates[0];
      if (row.section === 'flags') {
        assert.equal(term.unit,'flag',key);
        assert.equal(term.raw,1,key);
        flags.push({...context, file:row.file, lineNumber:row.lineNumber});
        continue;
      }
      results.push({...context, file:row.file, lineNumber:row.lineNumber, scale:1,
        expected:row.expected, actual:term.raw, delta:term.raw-row.expected, tolerance:0});
    }
  }
}
assert.ok(actions > 0);
assert.equal(results.length - originalCount + flags.length + missing.length, actions);
const mismatches = results.filter(row => row.delta !== 0).length;
evidence('phase34-reference.json', JSON.stringify({ revision: baseline.sourcePins.reference, pins,
  scope: 'Development comparison of exported component values only. Shared upstream data, no independent gameplay capture or whole-build validation.',
  actionSources: actions, mismatches, results, flagMatches:flags, unmatchedActions:missing },null,2) + '\n');
console.log(JSON.stringify({ comparisons: results.length, mismatches, actions,
  flagMatches: flags.length, unmatchedActions: missing.length }));
assert.equal(mismatches, 0);
