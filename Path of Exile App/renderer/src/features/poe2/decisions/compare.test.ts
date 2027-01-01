import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { craftTargets } from './craft-targets.ts';
import { createEngine, parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { shift } from '../evaluation.ts';
import { referenceSnapshot, reviewEntry } from '../paste-inbox/model.ts';
import { checkProtection, compareAll, compareItem, decisionWarnings, preferredDecision, previewWarnings, requiredRolls, supportedSlots, type Decision } from './compare.ts';
import { exactVaultItem, resolveClipboard } from './exact.ts';
import { validateGoals } from './goals.ts';
import { evaluateBuild } from '../evaluation.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const build = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const base = catalog.bases.find(b => b.name === 'Iron Ring')!;
const goals = { life: 3069, fire: 75, cold: 75, lightning: 75 };
const original = JSON.stringify(build);

function ring(cold = 31) {
  const draft = createDraft(itemData, base.id, 82);
  return structuredSnapshot(itemData, { ...draft, modifiers: [
    { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
    { id: 'Strength7', values: { additional_strength: 28 } },
    { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': cold } },
  ] });
}
function copied(cold = 31) {
  return ['Item Class: Rings', 'Rarity: Rare', 'Winter Reach', 'Iron Ring', '--------',
    'Item Level: 82', '--------', 'Adds 1 to 4 Physical Damage to Attacks (implicit)', '--------',
    '+120 to maximum Life', '+28 to Strength', '+' + cold + '% to Cold Resistance'].join('\r\n');
}

test('Monk · all 40 explicit ring choices share one encounter and require all four verified goals', () => {
  for (const penalty of [0, -10, -20, -30]) {
    for (let cold = 31; cold <= 35; cold++) {
      const row = reviewEntry({ id: 'paste', raw: copied(cold) }, items);
      assert.deepEqual(row.parsed?.unknown, []);
      const pasted = resolveClipboard(row, itemData);
      assert.ok(pasted);
      assert.deepEqual(pasted.raw!.modifiers, ring(cold).raw!.modifiers);
      const vaulted = exactVaultItem(referenceSnapshot(row), itemData, items);
      assert.deepEqual(vaulted, pasted.item);
      const [left, right] = compareAll(build, vaulted!, data, { penalty, enemy: 0 }, goals);
      assert.equal(left.slot, 'ring-one');
      assert.equal(right.slot, 'ring-two');
      for (const result of [left, right]) {
        assert.deepEqual(result.checks.map(c => c.before), [3068, 75, 75, 75]);
        assert.ok(result.checks.every(c => c.status !== 'unknown'));
      }
      assert.deepEqual(left.checks.map(c => c.value), [3074, 70 + penalty, 75, 70 + penalty]);
      assert.deepEqual(right.checks.map(c => c.value), [3074, 75, Math.min(75, 70 + cold + penalty), 75]);
      assert.equal(left.status, 'miss');
      assert.equal(right.status, penalty === -30 && cold < 35 ? 'miss' : 'met');
      if (penalty === -30) assert.deepEqual(requiredRolls(right), { cold: 35 });
    }
  }
  assert.equal(JSON.stringify(build), original);
});

test('an equipped Vault reference with unresolved lines cannot verify either ring swap', () => {
  const encounter = { penalty: 0, enemy: 0 };
  const item = ring().item;
  const valid = compareItem(build, item, 'ring-two', data, encounter, goals);
  assert.equal(valid.status, 'met');
  assert.equal(valid.baselineLife, 3068);
  assert.ok(valid.damage && valid.damage.after > valid.damage.before);
  assert.deepEqual(requiredRolls(valid), { cold: 5 });

  const damage = 'Adds 1 to 3 Physical Damage to Attacks';
  const raw = copied(35).replace('Adds 1 to 4 Physical Damage to Attacks (implicit)', damage)
    .replace('+120', '+110').replace('+28', '+30');
  const reference = referenceSnapshot(reviewEntry({ id: 'ring', raw }, items));
  assert.deepEqual(reference.item.unresolvedLines, [damage]);
  const equipped = structuredClone(build);
  equipped.equipment['ring-two'] = reference.item;
  const original = structuredClone(equipped);
  const rows = compareAll(equipped, item, data, encounter, goals);
  assert.deepEqual(rows.map(row => row.slot), ['ring-one', 'ring-two']);
  for (const row of rows) {
    assert.equal(row.status, 'unknown');
    assert.equal(row.blocker, undefined);
    assert.ok(row.build, 'a trial is still available');
    assert.deepEqual(row.checks, Object.entries(goals).map(([key, goal]) =>
      ({ key, goal, status: 'unknown', before: null, value: null })));
    assert.equal(row.baselineLife, null);
    assert.equal(row.damage, undefined);
    assert.match(row.damageReason!, /Ring 2.*unresolved modifiers/);
    assert.deepEqual(requiredRolls(row), {});
    assert.equal(row.reasons.length, 1);
    assert.match(row.reasons[0], /Ring 2.*unresolved modifiers/);
    assert.deepEqual(decisionWarnings(row), row.reasons);
  }
  assert.deepEqual(equipped, original);
});

test('only the selected weapon set supplies unresolved equipment warnings', () => {
  const equipped = structuredClone(build);
  const encounter = { penalty: 0, enemy: 0 };
  const item = ring().item;
  equipped.weaponSets[2]['main-hand'] = {
    ...equipped.weaponSets[1]['main-hand'], unresolvedLines: ['Unknown', 'Another line'],
  };
  equipped.equipment['ring-one'].unresolvedLines = [];
  const current = compareItem(equipped, item, 'ring-two', data, encounter, goals);
  assert.equal(current.status, 'met');
  assert.ok(current.damage);
  assert.deepEqual(current.reasons, []);

  equipped.weaponSet = 2;
  const active = compareItem(equipped, item, 'ring-two', data, encounter, goals);
  assert.equal(active.status, 'unknown');
  assert.equal(active.reasons.length, 1);
  assert.match(active.reasons[0], /Main Hand.*unresolved modifiers/);
  assert.deepEqual(requiredRolls(active), {});
});

test('unresolved lines on a disabled third ring do not replace existing eligibility diagnostics', () => {
  const equipped = structuredClone(build);
  equipped.equipment['ring-three'] = structuredClone(equipped.equipment['ring-one']);
  const item = ring().item;
  const compare = () => compareItem(equipped, item, 'ring-two', data, { penalty: 0, enemy: 0 }, goals);
  const inactive = compare();
  equipped.equipment['ring-three'].unresolvedLines = ['Unknown modifier'];
  const unresolved = compare();
  assert.deepEqual(unresolved.checks, inactive.checks);
  assert.deepEqual(unresolved.reasons, inactive.reasons);
  assert.deepEqual(unresolved.damageReason, inactive.damageReason);
});

test('slot warnings retain real requirement failures and suppress DPS even without goals', () => {
  const equipped = structuredClone(build);
  for (const slot of ['ring-one', 'ring-two'])
    equipped.equipment[slot].unresolvedLines = ['Unknown', 'Unknown'];
  const item = ring().item;
  const encounter = { penalty: 0, enemy: 0 };
  const noGoals = compareItem(equipped, item, 'ring-two', data, encounter, {});
  const warnings = decisionWarnings(noGoals);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /Ring 1.*unresolved modifiers/);
  assert.match(warnings[1], /Ring 2.*unresolved modifiers/);
  assert.equal(noGoals.damage, undefined);
  assert.equal(noGoals.baselineLife, null);

  const blocked = compareItem(equipped, { ...item, requirements: { ...base.requirements, strength: 999 } },
    'ring-two', data, encounter, goals);
  assert.equal(blocked.status, 'miss');
  assert.equal(blocked.blocker, 'requirements');
  assert.match(blocked.reasons.join(' '), /strength short by/);
  assert.ok(warnings.every(warning => blocked.reasons.includes(warning)));
});

test('swap warnings group repeated evidence while retaining blockers and the full per-goal record', () => {
  const item = ring().item;
  const encounter = { penalty: -30, enemy: 0 };
  const missed = compareItem(build, item, 'ring-two', data, encounter, goals);
  assert.deepEqual(decisionWarnings(missed), []);
  assert.deepEqual(missed.reasons, ['Cold short by 4 points.']);
  const capped = compareItem(build, item, 'ring-two', data, encounter, { fire: 80, cold: 80 });
  assert.deepEqual(decisionWarnings(capped), ['Fire, Cold · Goal exceeds the maximum of 75%.']);
  assert.equal(capped.reasons.length, 4);
  const blocked = compareItem(build, { ...item, requirements: { ...base.requirements, strength: 999 } },
    'ring-two', data, encounter, goals);
  assert.match(decisionWarnings(blocked).join(' '), /strength short by/);
  assert.match(previewWarnings(blocked).join(' '), /^You need \d+ more Strength to equip this item\.$/);
  assert.ok(previewWarnings({ ...blocked, reasons: [...blocked.reasons, 'Protected source removed.'] })
    .includes('Protected source removed.'));
  assert.ok(blocked.checks.every(check => check.status === 'unknown'));
  assert.deepEqual(decisionWarnings({ ...missed, reasons: ['Protected source removed.', ...missed.reasons] }),
    ['Protected source removed.']);
});

test('Gold Ring preview shows one equipment warning while Build checks retain every goal', () => {
  const raw = [
    'Item Class: Rings', 'Rarity: Rare', 'Victory Twirl', 'Gold Ring', '--------',
    'Requirements:', 'Level: 65', '--------', 'Item Level: 82', '--------',
    '13% increased Rarity of Items found (implicit)', '--------',
    '+120 to maximum Life', '19% increased Rarity of Items found',
    '+45% to Fire Resistance', '+31% to Cold Resistance', '+39% to Lightning Resistance',
    '+174 to maximum Mana',
  ].join('\n');
  const exact = resolveClipboard(reviewEntry({ id: 'gold-ring', raw }, items), itemData);
  assert.ok(exact);
  const rows = compareAll(build, exact.item, data, { penalty: 0, enemy: 0 }, goals);
  assert.equal(rows.length, 2);
  const warning = 'Equipment is unverified. Check both hands, granted skills and the item requirements.';
  const reason = 'equipment legality is not established.';
  const summary = 'Equipment unverified. Check both hands, granted skills and item requirements.';
  for (const row of rows) {
    const original = structuredClone(row);
    assert.equal(row.status, 'unknown');
    assert.equal(row.blocker, 'requirements');
    assert.equal(row.impact, undefined);
    assert.ok(row.checks.every(check => check.status === 'unknown' && check.value === null));
    assert.deepEqual(previewWarnings(row), [summary]);
    assert.deepEqual(previewWarnings({ ...row, reasons: ['Protected source removed.', ...row.reasons] }),
      ['Protected source removed.', summary]);
    assert.deepEqual(decisionWarnings(row), [warning, 'Life, Fire, Cold, Lightning · ' + reason]);
    assert.deepEqual(row, original);

    const onlyGoals = { ...row, reasons: row.reasons.filter(message => message !== warning) };
    assert.deepEqual(previewWarnings(onlyGoals), decisionWarnings(onlyGoals));

    const mixed = structuredClone(row);
    mixed.checks[0].reason = 'Campaign rewards are unknown.';
    mixed.reasons[1] = 'Life · Campaign rewards are unknown.';
    assert.deepEqual(previewWarnings(mixed), decisionWarnings(mixed));
  }
});

test('preview summarizes a shared quality warning and preserves exact Build checks', () => {
  const item = { ...ring().item, quality: 20, qualityType: 'Neural Catalyst' };
  const row = compareItem(build, item, 'ring-two', data, { penalty: 0, enemy: 0 }, goals);
  const original = structuredClone(row);
  const summary = 'Ring 2 · Item quality effects are unverified. Character changes are unavailable.';
  assert.equal(row.status, 'unknown');
  assert.equal(row.blocker, 'requirements');
  assert.deepEqual(previewWarnings(row), [summary]);
  assert.deepEqual(previewWarnings({ ...row, reasons: ['Protected source removed.', ...row.reasons] }),
    ['Protected source removed.', summary]);
  assert.deepEqual(decisionWarnings(row), [
    'Equipment is unverified. Check both hands, granted skills and the item requirements.',
    'Life, Fire, Cold, Lightning · equipment:ring-two: Alternate item quality effects are unresolved. equipment legality is not established.',
  ]);
  assert.deepEqual(row, original);
});

test('quality warnings name the evidence slot even when only the current build is affected', () => {
  const equipped = structuredClone(build);
  const item = ring().item;
  equipped.equipment['ring-one'] = { ...item, quality: 20, qualityType: 'Neural Catalyst' };
  for (const row of compareAll(equipped, item, data, { penalty: 0, enemy: 0 }, goals)) {
    assert.deepEqual(previewWarnings(row), [
      'Ring 1 · Item quality effects are unverified. Character changes are unavailable.',
    ]);
  }
});

test('mixed and partial quality evidence retains distinct issues and affected goal labels', () => {
  const item = { ...ring().item, quality: 20, qualityType: 'Neural Catalyst' };
  const encounter = { penalty: 0, enemy: 0 };
  const equipped = structuredClone(build);
  equipped.equipment['ring-one'] = item;
  const mixed = compareItem(equipped, item, 'ring-two', data, encounter, goals);
  assert.deepEqual(previewWarnings(mixed), decisionWarnings(mixed));
  assert.match(previewWarnings(mixed).join(' '), /Life, Fire, Cold, Lightning · .*ring-one.*ring-two/);

  const quality = compareItem(build, item, 'ring-two', data, encounter, { life: goals.life });
  const capped = compareItem(build, ring().item, 'ring-two', data, encounter, { cold: 80 });
  const partial = { ...quality, checks: [...quality.checks, ...capped.checks],
    reasons: [...quality.reasons, ...capped.reasons] };
  assert.deepEqual(previewWarnings(partial), decisionWarnings(partial));
  assert.match(previewWarnings(partial).join(' '), /Life · .*ring-two.*Cold · Goal exceeds/);
});

test('verified ring goals can pass without hit DPS, but an unresolved modifier blocks Life', () => {
  const unskilled = { ...build, poe2Skills: [] };
  const item = ring(35).item;
  const encounter = { penalty: -30, enemy: 0 };
  const result = compareItem(unskilled, item, 'ring-two', data, encounter, goals);
  assert.equal(result.status, 'met');
  assert.deepEqual(result.checks.map(c => [c.key, c.before, c.value]), [
    ['life', 3068, 3074], ['fire', 75, 75], ['cold', 75, 75], ['lightning', 75, 75],
  ]);
  assert.equal(result.damage, undefined);
  assert.match(result.damageReason ?? '', /skill|offence|DPS/i);

  const unresolved = structuredClone(item);
  (unresolved.explicit as unknown[]).push({ id: 'unknown', text: 'Unrecognized conditional effect', stats: [] });
  const blocked = compareItem(unskilled, unresolved, 'ring-two', data, encounter, goals);
  assert.equal(blocked.status, 'unknown');
  const life = blocked.checks.find(check => check.key === 'life');
  assert.equal(life?.status, 'unknown');
  assert.equal(life?.before, 3068);
  assert.equal(life?.value, null);
  assert.match(life?.reason ?? '', /Unrecognized conditional effect/i);
});

test('comparison shifts preserve zero and express resistance changes in percentage points', () => {
  assert.deepEqual(shift(75, 70, true), { delta: -5, relative: null });
  assert.deepEqual(shift(0, 11), { delta: 11, relative: null });
  assert.deepEqual(shift(2891, 2891), { delta: 0, relative: 0 });
  assert.equal(shift(null, 2891), null);
  assert.equal(shift(2891, NaN), null);
});

function protectedBuild(conflict = false) {
  return {
    ...structuredClone(build),
    equipment: {
      ...build.equipment,
      amulet: { itemId: 'unique:270', variantId: 'variant-2', name: 'Yoke of Suffering' },
    },
    weaponSets: {
      ...build.weaponSets,
      1: {
        ...build.weaponSets[1],
        'main-hand': { itemId: 'unique:345', variantId: 'variant-2', name: 'Voltaxic Rift' },
        'off-hand': { itemId: 'unique:254', name: 'Beyond Reach' },
      },
    },
    ...(conflict && { poe2Skills: [{ weaponSet: 1, enabled: true, selected: true,
      name: 'Lightning Arrow', supports: ['Metadata/Items/Gems/SupportGemElementalFocus'] }] }),
  } as typeof build;
}

test('protected interactions compare baseline evidence and only block newly lost sources or conflicts', () => {
  const rows = compareAll(build, ring().item, data, { penalty: 0, enemy: 0 }, goals);
  assert.equal(preferredDecision(checkProtection(rows, false, build)).slot, 'ring-two');

  const conflictBaseline = protectedBuild(true);
  const unchangedConflict = rows.map(row => ({ ...row, build: conflictBaseline })) as Decision[];
  const retained = checkProtection(unchangedConflict, true, conflictBaseline);
  assert.equal(retained[1].status, 'met');
  assert.equal(retained[1].blocker, undefined);
  assert.match(retained[1].reasons.join(' '), /Elemental Focus.*conflicts/);

  const missingSource = structuredClone(conflictBaseline);
  missingSource.weaponSets[1]['main-hand'] = null;
  const losingRows = rows.map(row => ({ ...row, build: missingSource,
    checks: structuredClone(row.checks) })) as Decision[];
  const lost = checkProtection(losingRows, true, conflictBaseline);
  assert.equal(lost[1].blocker, 'interaction');
  assert.equal(lost[1].status, 'miss');
  assert.match(lost[1].reasons.join(' '), /Voltaxic Rift.*removed/);
  assert.deepEqual(lost[1].checks, losingRows[1].checks);

  const requirementBlocked = checkProtection([{ ...losingRows[1], blocker: 'requirements' }], true, conflictBaseline)[0];
  assert.equal(requirementBlocked.blocker, 'requirements');
  assert.equal(requirementBlocked.status, 'miss');

  const newConflictBuild = protectedBuild(false);
  newConflictBuild.poe2Skills = [{ weaponSet: 1, enabled: true, selected: true,
    name: 'Lightning Arrow', supports: ['Metadata/Items/Gems/SupportGemElementalFocus'] }];
  const newlyConflicted = checkProtection(rows.map(row => ({ ...row, build: newConflictBuild })), true,
    protectedBuild(false));
  assert.equal(newlyConflicted[1].blocker, 'interaction');
  assert.match(newlyConflicted[1].reasons[0], /Elemental Focus/);

  const misses = compareAll(build, ring().item, data, { penalty: -30, enemy: 0 }, goals);
  assert.equal(preferredDecision(misses).slot, 'ring-two');
  assert.equal(preferredDecision(misses, 'ring-one').slot, 'ring-one');
});

test('Workshop keeps +35 within the 31–35 tier, and a cold-only success can still fail fire', () => {
  const plan = craftTargets(createEngine(catalog, base), 82, { cold: 35 });
  assert.deepEqual(plan.unsupported, []);
  assert.equal(plan.targets[0]?.minimum, 35);
  assert.equal(plan.targets[0]?.modId, 'ColdResist6');
  assert.deepEqual(craftTargets(createEngine(catalog, base), 1, { cold: 99 }).unsupported, ['cold']);
  const result = compareItem(build, ring(35).item, 'ring-one', data, { penalty: -30, enemy: 0 }, goals);
  assert.equal(result.checks.find(c => c.key === 'cold')?.status, 'met');
  assert.equal(result.checks.find(c => c.key === 'fire')?.status, 'miss');
  assert.equal(result.status, 'miss');
});

test('Partial listings, unresolved lines, unknown requirements and changed sets cannot pass', () => {
  for (const raw of [copied().replace('Item Level: 82', ''), copied() + '\nUnresolved mechanic',
    copied().replace('Adds 1 to 4 Physical Damage to Attacks (implicit)', ''), copied().replace('+120', '+12345')])
    assert.equal(resolveClipboard(reviewEntry({ id: 'partial', raw }, items), itemData), undefined);
  const item = ring().item;
  const check = (changes: object) => compareItem(build, { ...item, ...changes }, 'ring-two', data, { penalty: 0, enemy: 0 }, goals);
  assert.equal(check({ requirements: {} }).status, 'unknown');
  assert.equal(check({ unresolvedLines: ['Unknown'] }).status, 'unknown');
  assert.equal(check({ requirements: { ...base.requirements, strength: 999 } }).status, 'miss');
  assert.equal(compareItem({ ...build, weaponSet: 3 }, item, 'ring-two', data, { penalty: 0, enemy: 0 }, goals).status, 'unknown');
  assert.deepEqual(supportedSlots(build, { ...item, allowedSlots: ['helmet'] }, data), []);
  assert.throws(() => validateGoals({ life: -1 }));
  assert.throws(() => validateGoals({ cold: NaN }));
  assert.throws(() => validateGoals({ dps: 1 }));
});

test('weapon properties must agree with the pinned base before promotion from the clipboard', () => {
  const text = ['Item Class: Bows', 'Rarity: Normal', 'Crude Bow', '--------', 'Bow',
    'Physical Damage: 6-9', 'Critical Hit Chance: 5.00%', 'Attacks per Second: 1.20',
    '--------', 'Requirements:', 'Level: 1', '--------', 'Item Level: 82'].join('\n');
  const readWeapon = (raw: string) => resolveClipboard(reviewEntry({ id: 'bow', raw }, items), itemData);
  const bow = readWeapon(text);
  assert.ok(bow);
  assert.deepEqual(supportedSlots(build, bow.item, data), ['main-hand']);
  assert.equal(readWeapon(text.replace('6-9', '6-19')), undefined);
  assert.equal(readWeapon(text.replace('1.20', '1.20 (augmented)')), undefined);
});

test('Replacing a two-hand weapon previews the lost off hand and leaves other sets alone', () => {
  const weapon = catalog.bases.find(b => b.itemClass === 'Two Hand Mace' && b.modPool.length && !b.implicit.length)!;
  const draft = createDraft(itemData, weapon.id, 82);
  const { item } = structuredSnapshot(itemData, { ...draft, rarity: 'normal' });
  const equipped = structuredClone(build);
  equipped.weaponSets[1]['off-hand'] = { ...equipped.weaponSets[1]['main-hand'], name: 'Old off hand' };
  const result = compareItem(equipped, item, 'main-hand', data, { penalty: 0, enemy: 0 }, goals);
  assert.equal(result.removed, 'Old off hand');
  assert.equal((result.build as typeof build).weaponSets[1]['off-hand'], null);
  assert.deepEqual((result.build as typeof build).weaponSets[2], build.weaponSets[2]);
  assert.equal(equipped.weaponSets[1]['off-hand'].name, 'Old off hand');
});

test('goal success is independent of hit DPS and requires finite measurements on both sides', () => {
  const item = ring().item;
  const encounter = { penalty: 0, enemy: 0 };
  const noSkill = { ...build, poe2Skills: [] };
  const result = compareItem(noSkill, item, 'ring-two', data, encounter, goals);
  assert.equal(result.status, 'met');
  assert.equal(result.damage, undefined);
  assert.match(result.damageReason!, /Select a modeled skill/);
  const baseline = evaluateBuild(build, data, 0, 0);
  Object.assign(baseline.result.resources.life, { value: NaN });
  Object.assign(baseline.result.offence!, { dps: Infinity });
  const invalid = compareItem(build, item, 'ring-two', data, encounter, { life: 0 }, baseline);
  assert.equal(invalid.status, 'unknown');
  assert.equal(invalid.checks[0]?.before, null);
  assert.equal(invalid.checks[0]?.value, null);
  assert.equal(invalid.baselineLife, null);
  assert.equal(invalid.damage, undefined);
});
