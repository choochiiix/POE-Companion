import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTheorycraftingIndex, matchesRule } from '../features/theorycrafting/index-model.js';

const read = file => readFile(new URL(file, import.meta.url), 'utf8').then(JSON.parse);
const [skillsData, catalogData, treeData] = await Promise.all([
  read('../skills-data.json'),
  read('../catalog-data.json'),
  read('../../data-sources/pob-tree-3_29/tree.json'),
]);
const index = createTheorycraftingIndex({ skillsData, catalogData, treeData });
const rule = id => index.rules.find(entry => entry.id === id);
const skill = name => index.skills.byId[[...index.skills.active].find(entry => entry.name === name)?.id];

test('index retains pinned source ids, counts and snapshot evidence', () => {
  assert.equal(index.skills.active.length, 559);
  assert.equal(index.supports.records.length, 263);
  assert.equal(index.uniques.records.length, 3250);
  assert.equal(index.sources.skills.version, '2.67.2');
  assert.equal(index.sources.skills.schemaVersion, 2);
  assert.notEqual(index.sources.skills.version, String(index.sources.skills.schemaVersion));
  assert.equal(index.sources.catalog.sources.pob.version, '2.67.2');
  assert.equal(index.sources.catalog.sources.repoe.version, '3.29.3.6');
  assert.equal(index.sources.uniqueDefinitions.version, '2.67.2');
  assert.equal(index.sources.baseMetadata.version, '3.29.3.6');
  assert.match(index.sources.catalog.snapshot, /Mixed PoB static unique definitions \+ RePoE export/);
  assert.equal(index.sources.catalog.version, '3.29.3.6');
  assert.equal(index.sources.tree.version, '3.29');
  assert.equal(index.skills.byId['Metadata/Items/Gems/SkillGemFireball'].provenance.file, 'crafting-ui/skills-data.json');
  assert.equal(index.tree.byId['60501'].provenance.recordIds[0], '60501');
});

test('unique identity keeps every variant and prefers current non-legacy by default', () => {
  const brotherhood = index.uniques.records.filter(item => item.name === 'Call of the Brotherhood');
  assert.equal(brotherhood.length, 2);
  assert.equal(brotherhood.find(item => item.isDefaultVariant).variant, 'Current');
  assert.equal(brotherhood.find(item => item.isDefaultVariant).legacy, false);
  assert.equal(index.uniques.records.find(item => item.name === "Doryani's Prototype").id, 'body.lua:32198:1');
  assert.equal(index.uniques.records.find(item => item.name === "Doryani's Prototype").provenance.version, '2.67.2');
  assert.equal(index.uniques.records.find(item => item.name === "Doryani's Prototype").baseProvenance.version, '3.29.3.6');
  assert.equal(index.uniques.families.find(group => group.name === "Doryani's Prototype").defaultVariantId, 'body.lua:32198:1');
});

test('Fireball finds Heart of Flame and conditional Exposure options with exact pinned text', () => {
  const fireball = skill('Fireball');
  assert.deepEqual(fireball.mechanics.damageTypes, ['fire']);
  assert.equal(fireball.mechanics.isDirectHit, true);
  assert.equal(matchesRule(rule('skill.direct-hit.fire'), fireball), true);
  assert.equal(rule('node.heart-of-flame').evidence, 'rule-based');
  assert.match(rule('node.heart-of-flame').explanation, /30% increased Fire Damage/);
  assert.match(rule('node.heart-of-flame').explanation, /Damage Penetrates 6% Fire Resistance/);
  assert.equal(rule('node.heart-of-flame').provenance.recordIds[0], '60501');
  assert.equal(rule('node.mastermind-of-discord').evidence, 'conditional');
  assert.ok(rule('node.mastermind-of-discord').conditions.some(condition => condition.includes('Fire Exposure')));
  assert.match(rule('node.mastermind-of-discord').explanation, /Exposure you inflict applies an extra -25%/);
  assert.match(rule('node.corrosive-elements.exposure').explanation, /Fire Skills have a 25% chance to apply Fire Exposure on Hit/);
  assert.match(rule('node.corrosive-elements.exposure').explanation, /Fire Exposure applies -10% to Fire Resistance for 4 seconds/);
});

test('Fire Mastery preserves cluster prerequisite and individual effect evidence', () => {
  const mastery = index.tree.masteries.find(node => node.masteryEffects.some(effect => effect.effect === 24180));
  assert.ok(mastery);
  assert.equal(mastery.name, 'Fire Mastery');
  assert.deepEqual(mastery.masteryEffects.find(effect => effect.effect === 24180).stats, ['Fire Exposure you inflict applies an extra -5% to Fire Resistance']);
  assert.ok(rule('mastery.fire-exposure').conditions.some(condition => condition.includes('cluster')));
  assert.equal(rule('mastery.fire-exposure').provenance.recordIds[0], String(mastery.id));
});

test('Doryani rule uses exact item text and rejects hybrid, minion, non-lightning or DoT skills', () => {
  const doryani = index.uniques.records.find(item => item.name === "Doryani's Prototype");
  const doryaniRule = rule('unique.doryanis-prototype.lightning-hit');
  assert.equal(doryani.variant, 'Current');
  assert.match(doryani.text, /Deal no Non-Lightning Damage/);
  assert.match(doryani.text, /Nearby Enemies have Lightning Resistance equal to yours/);
  assert.match(doryani.text, /Armour also applies to Lightning Damage taken from Hits/);
  assert.equal(doryaniRule.evidence, 'conditional');
  assert.match(doryaniRule.explanation, /outgoing lightning damage/);
  assert.match(doryaniRule.explanation, /incoming Lightning Damage from Hits \(not lightning Damage over Time\)/);
  assert.match(doryaniRule.summary, /nearby enemies.*lightning resistance/i);
  assert.ok(doryaniRule.conditions.some(condition => /incoming lightning damage over time bypasses Armour/i.test(condition)));
  assert.equal(matchesRule(doryaniRule, skill('Arc'), { uniqueId: doryani.id }), true);
  assert.equal(matchesRule(doryaniRule, skill('Fireball'), { uniqueId: doryani.id }), false);
  assert.equal(matchesRule(doryaniRule, skill('Essence Drain'), { uniqueId: doryani.id }), false);
  const absolution = skill('Absolution');
  assert.deepEqual([...absolution.mechanics.damageTypes].sort(), ['lightning', 'physical']);
  assert.equal(matchesRule(doryaniRule, absolution, { uniqueId: doryani.id }), false, 'The item forbids Absolution\'s physical hit damage');
  assert.equal(matchesRule(rule('skill.direct-hit.lightning'), absolution), false, 'Player lightning item synergies exclude minion spells');
  assert.equal(matchesRule({ match: { allTags: ['lightning'] } }, absolution, { requireDirectHit: true }), false, 'Direct-hit item candidates must come from the player actor');
  const doryaniSupportRule = rule('support.doryanis-prototype.lightning-only');
  assert.deepEqual(doryaniSupportRule.supportRestrictions.disallowedDamageTags, ['fire', 'cold', 'chaos', 'physical']);
  assert.equal(matchesRule(doryaniSupportRule, index.supports.records.find(support => support.name === 'Added Fire Damage'), { uniqueId: doryani.id }), true);
  assert.ok(doryaniRule.conditions.some(condition => /outgoing lightning damage over time/i.test(condition)));
});

test('Replica Blood Thorn has a current indexed rule for Fire hits with scoped conditions', () => {
  const replica = index.uniques.records.find(item => item.name === 'Replica Blood Thorn' && item.isDefaultVariant);
  const replicaRule = rule('unique.replica-blood-thorn.fire-hit');
  assert.ok(replica);
  assert.equal(replica.id, 'staff.lua:4156:2');
  assert.equal(replica.variant, 'Current');
  assert.equal(replica.legacy, false);
  assert.ok(replica.explicit.some(modifier => modifier.text === '100% increased Fire Damage'));
  assert.ok(replica.explicit.some(modifier => modifier.text === 'Curse Enemies with Flammability on Block'));
  assert.ok(replica.explicit.some(modifier => modifier.text === 'Reflects (22-44) Fire Damage to Attackers on Block'));
  assert.equal(replicaRule.provenance.recordIds[0], 'staff.lua:4156:2');
  assert.equal(replica.provenance.version, '2.67.2');
  assert.equal(replica.baseProvenance.version, '3.29.3.6');
  assert.equal(replicaRule.provenance.version, '2.67.2');
  assert.equal(matchesRule(replicaRule, skill('Fireball'), { uniqueId: replica.id }), true);
  assert.equal(matchesRule(replicaRule, skill('Essence Drain'), { uniqueId: replica.id }), false);
  assert.match(replicaRule.explanation, /100% increased Fire Damage/);
  assert.ok(replicaRule.conditions.some(condition => /attack speed.*outside the spell-hit comparison/i.test(condition)));
  assert.ok(replicaRule.conditions.some(condition => /Flammability on block.*outside the spell-hit comparison/i.test(condition)));
});

test('lightning examples are direct-hit spells and attack-only candidates do not match', () => {
  for (const name of ['Arc', 'Spark', 'Ball Lightning', 'Lightning Conduit']) {
    const candidate = skill(name);
    assert.ok(candidate, name);
    assert.equal(candidate.mechanics.isDirectHit, true, name);
    assert.equal(matchesRule(rule('skill.direct-hit.lightning'), candidate), true, name);
  }
  const attack = index.skills.active.find(candidate => candidate.tags.includes('attack') && candidate.rules?.skillTypes?.includes('Attack'));
  if (attack) assert.equal(matchesRule(rule('skill.direct-hit.lightning'), attack), false);
});

test('every active gem receives conservative actor, delivery and source evidence facts', () => {
  for (const candidate of index.skills.active) {
    const mechanics = candidate.mechanics;
    assert.ok(mechanics, candidate.name);
    assert.ok(['player', 'minion'].includes(mechanics.actor), candidate.name);
    assert.ok(['direct-hit', 'hit-and-dot', 'damage-over-time', 'non-damaging'].includes(mechanics.delivery), candidate.name);
    assert.equal(mechanics.isPlayerSkill, mechanics.actor === 'player', candidate.name);
    assert.equal(mechanics.isMinionSkill, mechanics.actor === 'minion', candidate.name);
    assert.ok(Array.isArray(mechanics.damageTypes), candidate.name);
    assert.ok(Array.isArray(mechanics.evidence.delivery), candidate.name);
    assert.equal(mechanics.isDirectHit, mechanics.delivery === 'direct-hit' || mechanics.delivery === 'hit-and-dot', candidate.name);
    assert.equal(mechanics.isDamageOverTime, mechanics.delivery === 'damage-over-time' || mechanics.delivery === 'hit-and-dot', candidate.name);
  }
  assert.equal(index.skills.active.filter(candidate => candidate.mechanics.applicability === 'conditional').length > 0, true);
});

test('profile facts distinguish player attacks, minions, hybrids, DoT and utility skills', () => {
  const heavyStrike = skill('Heavy Strike');
  assert.equal(heavyStrike.mechanics.skillKind, 'attack');
  assert.equal(heavyStrike.mechanics.delivery, 'direct-hit');
  assert.equal(heavyStrike.mechanics.isDirectHit, true, 'attack descriptions supply hit evidence when Damage is absent');

  const absolution = skill('Absolution');
  assert.equal(absolution.mechanics.actor, 'minion');
  assert.equal(absolution.mechanics.isDirectHit, true, 'minion hit fact is retained but actor remains explicit');
  assert.equal(matchesRule(rule('skill.profile.minion'), absolution), true);
  assert.equal(matchesRule(rule('skill.profile.player-direct-hit'), absolution), false);

  const essenceDrain = skill('Essence Drain');
  assert.equal(essenceDrain.mechanics.delivery, 'hit-and-dot');
  assert.equal(matchesRule(rule('skill.profile.player-hit-and-dot'), essenceDrain), true);

  const righteousFire = skill('Righteous Fire');
  assert.equal(righteousFire.mechanics.delivery, 'damage-over-time');
  assert.equal(righteousFire.mechanics.isDirectHit, false, 'per-second source lines are not hits');
  assert.equal(matchesRule(rule('skill.profile.player-dot'), righteousFire), true);

  const conversionTrap = skill('Conversion Trap');
  assert.equal(conversionTrap.mechanics.delivery, 'non-damaging');
  assert.equal(conversionTrap.mechanics.isProxy, true);
});

test('attack and minion summon descriptions do not borrow each other\'s hit evidence', () => {
  assert.equal(skill('Barrage').mechanics.delivery, 'direct-hit', 'projectile attack wording supplies hit evidence');
  assert.equal(skill('Flicker Strike').mechanics.delivery, 'direct-hit', 'attack-with-weapon wording supplies hit evidence');
  assert.equal(skill('Ensnaring Arrow').mechanics.delivery, 'non-damaging', 'snare-only wording does not imply damage');

  for (const name of ['Summon Raging Spirit', 'Raise Zombie', 'Summon Chaos Golem', 'Summon Reaper']) {
    const candidate = skill(name);
    assert.equal(candidate.mechanics.actor, 'minion', name);
    assert.equal(candidate.mechanics.delivery, 'non-damaging', `${name} casts a summon; its minion actions are not the cast hit`);
    assert.equal(candidate.mechanics.isDamageOverTime, false, `${name} does not inherit a minion aura/DoT as cast damage`);
  }

  assert.equal(skill('Artillery Ballista').mechanics.isProxy, true);
  assert.equal(skill('Artillery Ballista').mechanics.delivery, 'direct-hit', 'totem attack damage is explicit in the cast description');
});

test('utility, damage over time, and secondary hit text do not imply ordinary weapon or spell hits', () => {
  for (const name of ['Wrath', 'Enfeeble', 'Punishment', 'Flame Link', 'Pact of Beidat']) {
    assert.equal(skill(name).mechanics.delivery, 'non-damaging', name);
  }
  for (const name of ['Blight', 'Contagion', 'Corrupting Fever', 'Desecrate', 'Flame Wall', 'Plague Bearer']) {
    assert.equal(skill(name).mechanics.delivery, 'damage-over-time', name);
  }
  for (const name of ['Herald of Thunder', 'Herald of Ice', 'Molten Shell']) {
    assert.equal(skill(name).mechanics.isSecondaryDamage, true, name);
    assert.equal(matchesRule(rule('skill.profile.player-direct-hit'), skill(name)), false, name);
  }
  assert.equal(skill('Smite').mechanics.isDirectHit, true, 'its attack hits independently of the aura it grants');
  assert.equal(skill('Hexblast').mechanics.isDirectHit, true, 'a Hex tag does not make a damaging spell a curse');
  assert.equal(skill('Essence Drain').mechanics.delivery, 'hit-and-dot');
});

test('unique conditions require the actual elemental mechanic and delivery', () => {
  const threeDragons = rule('unique.three-dragons.elemental-ailments');
  const dragonsContext = { uniqueId: threeDragons.match.uniqueIds[0], requireDirectHit: true };
  assert.equal(matchesRule(threeDragons, skill('Fireball'), dragonsContext), true);
  assert.equal(matchesRule(threeDragons, skill('Ethereal Knives'), dragonsContext), false);

  const inpulsa = rule('unique.inpulsa.shock');
  const inpulsaContext = { uniqueId: inpulsa.match.uniqueIds[0], requireDirectHit: true };
  assert.equal(matchesRule(inpulsa, skill('Arc'), inpulsaContext), true);
  assert.equal(matchesRule(inpulsa, skill('Herald of Thunder'), inpulsaContext), false);
  assert.equal(matchesRule(threeDragons, skill('Herald of Thunder'), dragonsContext), false);
  assert.equal(matchesRule(threeDragons, skill('Holy Flame Totem'), dragonsContext), false);
});

test('setup notes distinguish exact gem variants and their enabling mechanics', () => {
  assert.match(skill('Lightning Conduit').mechanics.setupNotes[0], /separate skill.*consumes Shock/i);
  assert.deepEqual(skill('Lightning Conduit of the Heavens').mechanics.setupNotes, []);
  assert.match(skill('Hexblast').mechanics.setupNotes[0], /Hex before the hit.*Reapply/i);
  assert.match(skill('Flicker Strike').mechanics.setupNotes[0], /Frenzy Charges.*cooldown/i);
  assert.match(skill('Detonate Dead').mechanics.setupNotes[0], /provide corpses.*spell damage/i);
  assert.match(skill('Divine Retribution').mechanics.setupNotes[0], /block a hit/i);
  assert.equal(skill('Snipe').mechanics.isTrigger, true);
  assert.equal(skill('Barrage').mechanics.isTrigger, false, 'cannot be triggered is an exclusion');
  assert.deepEqual(skill('Arc').mechanics.setupNotes, []);
});

test('profile match predicates retain explicit actor, delivery and damage-type checks', () => {
  const fireball = skill('Fireball');
  assert.equal(matchesRule({ match: { mechanics: { actor: 'player', delivery: 'direct-hit', allDamageTypes: ['fire'], isSpell: true } } }, fireball), true);
  assert.equal(matchesRule({ match: { mechanics: { actor: 'minion', delivery: 'direct-hit' } } }, fireball), false);
  assert.equal(matchesRule({ match: { mechanics: { actor: 'player', excludeDamageTypes: ['physical'] } } }, fireball), true);
  assert.equal(matchesRule({ match: { mechanics: { actor: 'player', excludeDamageTypes: ['fire'] } } }, fireball), false);
});

