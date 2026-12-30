import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { indexTree } from '../tree-model.ts';
import { layoutTree } from '../tree-layout.ts';
import { heatAt, heatColor, heatOpacity, rasterizeHeat } from './heat-field.ts';
import { matchTreeStats, statFamilies, type HeatSource } from './stat-heatmap.ts';
import { statAmount } from './stat-strength.ts';

function passive(id: string, x: number, stats: string[], group = '1'): HeatSource & { group: string } {
  return { id, x, y: 0, type: 'small', stats, group };
}

test('one powerful match is hotter than two adjacent minor matches, which beat one minor match', () => {
  const minor = ['+5% to [Resistances|Fire Resistance]'];
  const nodes = [
    passive('major', -3000, ['+20% to Fire Resistance']),
    passive('left', 0, minor),
    passive('right', 125, minor, '2'),
    passive('alone', 3000, minor),
  ];
  const { hits, radius, hotspots } = matchTreeStats(nodes, 'resistances', '');
  const strong = hits.get('major')!, pair = hits.get('left')!, single = hits.get('alone')!;
  assert.equal(strong.nearby, 0);
  assert.equal(pair.nearby, 1, 'Distance counts even across different source groups');
  assert.equal(pair.strength, single.strength);
  assert.ok(strong.heat > pair.heat && pair.heat > single.heat);
  assert.ok(strong.heat > heatAt(62.5, 0, [...hits.values()], radius).heat);
  assert.equal(hotspots.length, 3);
  assert.equal(hotspots[0], strong);
  assert.equal(matchTreeStats(nodes, 'resistances', '+5%').hits.get('alone')!.strength, single.strength);
  assert.equal(heatAt(1500, 0, [...hits.values()], radius).heat, 0);
});

test('evidence stays visible but siblings, variants and conditions cannot manufacture extra nodes', () => {
  const normal = passive('normal', 0, ['5% increased Damage']);
  const mixed = passive('mixed', 4000, ['5% increased Damage if you have 100 Mana', '100% increased Armour']);
  mixed.variantEffects = [
    { effectId: 50, stats: ['5% increased Damage while moving'], skillName: 'Moving' },
    { effectId: 51, stats: ['30% increased Damage while stationary'], skillName: 'Still' },
  ];
  const other = passive('other', 7500, ['30% increased Damage']);
  const nodes = [normal, mixed, other];
  const all = matchTreeStats(nodes, 'damage', '');
  const selected = matchTreeStats(nodes, 'damage', '', { mixed: 50 });
  assert.equal(all.hits.get('mixed')!.lines.length, 3);
  assert.equal(all.hits.get('mixed')!.strength, all.hits.get('other')!.strength);
  const hit = selected.hits.get('mixed')!;
  assert.equal(hit.strength, selected.hits.get('normal')!.strength);
  assert.equal(hit.nearby, 0);
  assert.equal(hit.lines[1].effectId, 50);
  assert.ok(hit.lines.every(line => line.conditional));
  assert.equal(matchTreeStats(nodes, 'damage', 'while stationary', { mixed: 50 }).hits.size, 0);
  assert.equal(matchTreeStats(nodes, 'mana', '').hits.get('mixed')!.strength, .16);
  assert.equal(matchTreeStats(nodes, '', '').hits.size, 0);
  assert.equal(matchTreeStats(nodes, 'damage', 'armour').hits.size, 0);
});

test('amounts preserve comparable units, direction, target and condition boundaries', () => {
  assert.equal(statAmount('Regenerate 0.2% of maximum Life per second')?.value, .2);
  assert.equal(statAmount('+1% to Maximum Fire Resistance per 3 Red Support Gems Socketed')?.value, 1);
  assert.equal(statAmount('If you have 20 Rage, gain 5% increased Attack Speed')?.value, 5);
  assert.equal(statAmount('Projectiles deal 0% more damage to targets in the first 3.5 m'), undefined);
  assert.equal(statAmount('10% reduced maximum Life')?.penalty, true);
  assert.equal(statAmount('-20% to all Elemental Resistances')?.penalty, true);
  assert.equal(statAmount('10% less Damage taken')?.penalty, false);
  assert.equal(statAmount('10% reduced Mana Cost')?.penalty, false);
  assert.equal(statAmount('Damage Penetrates 6% of Enemy Elemental Resistances')?.penalty, false);
  const key = (text: string) => statAmount(text)?.key;
  assert.equal(key('+2% to Maximum Cold Resistance'), key('+1% to Maximum Fire Resistance while Ignited'));
  assert.notEqual(key('+2% to Maximum Cold Resistance'), key('+2% to Cold Resistance'));
  assert.notEqual(key('+20 to maximum Life'), key('+20% to maximum Life'));
  assert.notEqual(key('Minions have 5% increased maximum Life'), key('5% increased maximum Life'));
});

test('the cached field and the match list agree and close inspection has no heat wash', () => {
  const points = [{ x: -20, y: 10, strength: .92 }, { x: 520, y: 14, strength: .22 }];
  const field = rasterizeHeat(points, 780)!;
  const { pixels, width, height, step, left, top } = field;
  assert.equal(rasterizeHeat([], 0), undefined);
  assert.equal(pixels[3], 0);
  assert.equal(pixels[pixels.length - 1], 0);
  for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) {
    const { heat } = heatAt(left + (x + .5) * step, top + (y + .5) * step, points, 780);
    const i = (x + y * width) * 4;
    if (heat < .002) continue;
    assert.equal('rgb(' + pixels[i] + ' ' + pixels[i+1] + ' ' + pixels[i+2] + ')', heatColor(heat));
  }
  assert.equal(heatOpacity(.015), 1);
  assert.ok(heatOpacity(.04) > heatOpacity(.065) && heatOpacity(.065) > heatOpacity(.1));
  assert.equal(heatOpacity(.15), 0);
  assert.equal(heatOpacity(.45), 0);
});

test('real tree filters preserve markup labels, controls, declared variants and named sources', () => {
  const tree = JSON.parse(readFileSync('renderer/public/poe2/tree/tree.json', 'utf8'));
  const nodes = [...layoutTree(indexTree(tree, 'Warrior'), tree.ascendancies).nodes.values()];
  const chill = matchTreeStats(nodes, 'ailments', 'reduced effect of chill on you');
  assert.ok(chill.hits.get('48699')!.strength > chill.hits.get('13701')!.strength);
  assert.equal(statAmount('20% reduced maximum Life')?.penalty, true);
  const res = matchTreeStats(nodes, 'resistances', '');
  assert.equal(res.hits.size, 184);
  assert.equal(res.hits.get('4547')!.lines.length, 2);
  assert.equal(res.hits.get('4547')!.lines[0].text, '+3% to all Elemental Resistances');
  const damage = matchTreeStats(nodes, 'damage', '', { '52121': 48839 });
  assert.equal(damage.hits.get('2397')!.lines.length, 4);
  assert.ok(damage.hits.get('52121')!.lines.every(line => line.effectId === 48839));
  const life = matchTreeStats(nodes, 'life', 'maximum life');
  assert.ok(life.hits.get('3165')!.strength > life.hits.get('2226')!.strength);
  for (const [id] of statFamilies) {
    const { hits, hotspots } = matchTreeStats(nodes, id, '');
    assert.ok(hotspots.length && hotspots.length <= hits.size);
    assert.ok([...hits.values()].every(hit => hit.heat >= hit.strength && hit.heat <= 1 && hit.nearby >= 0));
    assert.ok(hotspots.every((hit, index) => !index || hit.heat <= hotspots[index - 1].heat));
  }
});
