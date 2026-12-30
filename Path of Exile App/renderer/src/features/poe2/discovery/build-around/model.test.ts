import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pairGuides } from '../../../../../../calculation-engine/poe2/discovery/pair-guides.ts';
import { plainLine } from '../../../../../../calculation-engine/poe2/discovery/link-signals.ts';
import type { Poe2ReferenceData } from '../../theory-data.ts';
import { buildAround, type Seed } from './model.ts';
import { compatible, researchIndex, researchNote } from './profiles.ts';

const read = (path: string) => JSON.parse(readFileSync('renderer/public/poe2/' + path, 'utf8'));
const data: Poe2ReferenceData = {
  catalog: read('items/items.json'), skills: read('skills/data.json'), tree: read('tree/tree.json'), issues: [],
};
const index = researchIndex(data);
function start(name: string, kind: Seed['kind'] = 'unique'): Seed {
  const variants = index.byName.get(name)?.filter(row => row.kind === kind);
  const record = variants?.find(row => row.skill?.craftingLevel) ?? variants?.[0];
  assert.ok(record, 'missing fixture ' + name);
  return { id: record.id, kind };
}

test('each guide resolves to a compatible pair with current, normalized evidence', () => {
  const matches = (name: string, text: string) => (index.byName.get(name) ?? [])
    .filter(row => row.lines.some(line => line.toLowerCase().includes(plainLine(text).toLowerCase())));
  for (const guide of pairGuides) {
    const left = matches(guide.from, guide.fromLine);
    const right = matches(guide.to, guide.toLine);
    assert.ok(left.some(a => right.some(b => compatible(a, b))), guide.from + ' / ' + guide.to);
  }
});

test('a bow finds a skill, quiver, tree, ascendancy and selectable hosts without mismatched weapons', () => {
  const seed = start('Voltaxic Rift');
  const { groups } = buildAround(data, seed);
  assert.equal(groups.skill[0].name, 'Lightning Arrow');
  assert.equal(groups.unique[0].name, 'Beyond Reach');
  assert.equal(groups.notable[0].name, 'Essence of the Storm');
  assert.equal(groups.ascendancy[0].name, 'Strike Twice');
  assert.ok(groups.support.length && groups.support.every(row => row.host?.id === groups.skill[0].id));
  assert.ok(!groups.support.some(row => row.name === 'Electrocute'));
  assert.ok(!groups.skill.some(row => row.name === 'Lightning Spear'));
  const arc = start('Arc', 'skill');
  const alternate = buildAround(data, seed, new Set([groups.unique[0].id]), arc.id);
  assert.ok(alternate.groups.support.length && alternate.groups.support.every(row => row.host?.id === arc.id));
  assert.ok(!alternate.groups.unique.some(row => row.name === 'Beyond Reach'));
});

test('skill suggestions keep special grants, part restrictions and costs visible', () => {
  const fire = buildAround(data, start('Fireball', 'skill')).groups;
  assert.equal(fire.skill[0].name, 'Living Bomb');
  assert.equal(fire.unique[0].name, 'The Searing Touch');
  assert.equal(fire.notable[0].name, 'Blazing Arms');
  assert.match(fire.support.find(row => row.name.startsWith('Multishot'))?.condition ?? '', /Firebolts/);
  const chest = buildAround(data, start('Bramblejack')).groups;
  assert.match(chest.skill.find(row => row.name === 'Runic Tempering')?.availability ?? '', /Serle's Grit/);
  assert.ok(!chest.unique.some(row => row.detail === 'Body Armour'));
  assert.ok(!chest.ascendancy.some(row => row.detail === 'Smith of Kitava'));
  assert.equal(buildAround(data, start('Archmage', 'skill')).groups.skill[0].id, start('Spark', 'skill').id);
  assert.equal(buildAround(data, start('Charged Staff', 'skill')).groups.skill[0].name, 'Siphoning Strike');
});

test('socketless skills offer links only after choosing a specific companion', () => {
  for (const name of ['Detonate', 'Smash to Smithereens']) {
    const seed = start(name, 'skill');
    const result = buildAround(data, seed);
    assert.ok(result.noSockets);
    assert.deepEqual(result.groups.support, []);
    assert.deepEqual(buildAround(data, seed, undefined, 'missing').groups.support, []);
    const host = result.groups.skill[0];
    const other = buildAround(data, seed, undefined, host.id);
    assert.ok(other.groups.support.length);
    assert.ok(other.groups.support.every(row => row.host?.id === host.id && row.via?.name === host.name));
  }
});

test('missing and variable item effects never become invented local rolls', () => {
  const oro = buildAround(data, start("Oro's Sacrifice"));
  assert.match(oro.seed?.note?.url ?? '', /^https:\/\/poe2db\.tw\/us\//);
  assert.equal(researchNote({ ...oro.seed!.item!, explicit: [{ text: 'Actual local modifier' }] }), undefined);
  const bell = buildAround(data, start('Graveturn Bell'));
  assert.equal(bell.seed?.note?.baseType, 'Torture Wand');
  assert.equal(bell.groups.skill[0].name, 'Chaos Bolt');
  assert.equal(bell.groups.skill[0].relationship, 'Grant');
  const sword = buildAround(data, start('Requiem'));
  assert.equal(sword.seed?.note?.baseType, 'Dark Blade');
  assert.ok(sword.seed?.signals.has('Rage'));
  assert.ok(!sword.groups.skill.some(row => row.name === 'Requiem'));
  assert.ok(buildAround(data, start('The Last Lament')).groups.skill.some(row =>
    row.name === 'Requiem' && row.relationship === 'Grant'));
  assert.ok(bell.groups.notable.some(row => row.via?.name === 'Chaos Bolt'));
  assert.equal(buildAround(data, start("Oro's Sacrifice")).groups.skill[0].name, 'Infernal Step');
  assert.match(bell.context ?? '', /No verified modifiers/);
  const spark = start('Spark', 'skill');
  const jewel = buildAround(data, start('Prism of Belief'), undefined, undefined, spark.id);
  assert.match(jewel.context ?? '', /rolled skill/);
  assert.equal(jewel.groups.skill[0].id, spark.id);
  assert.equal(jewel.groups.support[0].host?.id, spark.id);
  assert.ok(jewel.groups.notable.every(row => row.via?.name === 'Spark'));
  assert.ok(buildAround(data, start('From Nothing')).groups.notable.every(row => row.detail !== 'Keystone'));
  assert.equal(buildAround({ issues: [] }, spark).seed, undefined);
});

test('focus recomputes the entire plan, keeping the item and exact host together', () => {
  const seed = start('Voltaxic Rift');
  const arc = start('Arc', 'skill');
  const result = buildAround(data, seed, undefined, arc.id);
  assert.equal(result.focus?.id, arc.id);
  assert.equal(result.groups.skill[0].id, arc.id);
  assert.equal(result.groups.unique[0].name, 'Levinstone');
  assert.ok(!result.groups.unique.some(row => ['Call of the Brotherhood', "Doryani's Prototype"].includes(row.name)));
  assert.ok(result.groups.notable.some(row => row.via?.id === arc.id && row.topic === 'Shock'));
  assert.ok(result.groups.support.every(row => row.host?.id === arc.id));
  assert.ok(!result.groups.support.some(row => /elemental penetration/i.test(row.name)));
  assert.ok(result.groups.ascendancy.some(row => row.name === 'Strike Twice' && row.via?.id === arc.id));
  const arrow = start('Lightning Arrow', 'skill');
  const changed = buildAround(data, seed, undefined, arrow.id);
  assert.equal(changed.groups.unique[0].name, 'Beyond Reach');
  const excluded = buildAround(data, seed, new Set([arc.id]), arc.id);
  assert.equal(excluded.focus, undefined);
  assert.ok(!excluded.groups.support.some(row => row.host?.id === arc.id));
  assert.equal(buildAround(data, seed).groups.skill[0].id, arrow.id);
});

test('catalog anchors favour actual resource loops and interactions over incidental stats', () => {
  const skill = (name: string) => buildAround(data, start(name, 'skill')).groups;
  assert.equal(skill('Essence Drain').skill[0].name, 'Contagion');
  assert.equal(skill('Rapid Shot').skill[0].topic, 'Heat');
  assert.equal(skill('Gas Grenade').skill[0].name, 'Explosive Shot');
  assert.equal(skill('Flicker Strike').skill[0].topic, 'Power Charges');
  assert.match(skill('Flicker Strike').skill[0].condition ?? '', /cannot gain Power Charges while/);
  assert.equal(skill('Raise Zombie').unique[0].name, 'Hand of Weeping Black');
  assert.equal(buildAround(data, start('Hand of Weeping Black')).groups.skill[0].name, 'Raise Zombie');
  assert.equal(skill('Skeletal Warrior').unique[0].name, 'The Dark Defiler');
  assert.equal(skill('Skeletal Sniper').ascendancy[0].topic, 'Spirit reservation');
  assert.equal(skill('Poisonburst Arrow').notable[0].name, 'Quick Fingers');
  assert.equal(buildAround(data, start('Headhunter')).groups.unique[0].topic, 'Rare kills');
  assert.equal(buildAround(data, start('Ingenuity')).groups.unique[0].topic, 'Ring bonuses');
  assert.equal(buildAround(data, start("Doryani's Prototype")).groups.unique[0].name, 'Andvarius');
});

test('a support reached through an example retains both intervening sources', () => {
  const result = buildAround(data, start("Kalandra's Touch"));
  const host = result.groups.skill[0];
  assert.ok(host.via);
  const focused = buildAround(data, start("Kalandra's Touch"), undefined, host.id);
  assert.equal(focused.groups.support[0].bridge?.id, host.via.id);
  assert.equal(focused.groups.support[0].via?.id, host.id);
  assert.ok(focused.groups.support[0].source.toLowerCase().includes('opposite ring'));
});
