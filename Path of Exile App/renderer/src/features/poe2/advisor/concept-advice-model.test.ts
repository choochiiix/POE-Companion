import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  conceptPieces,
  inferSupportGoal,
  rankConceptSupports,
  sourceLines,
  unresolvedPieceIds,
} from './concept-advice-model.ts';
import { materializePlan } from '../discovery/plan-model.ts';
import { prepareSkill } from './setup.ts';
import { recommend, shortlist, type Advice } from './recommend.ts';
import { checkLink } from './links.ts';
import { conceptPackages } from './concept-packages.ts';
import { activeProfile } from './profile.ts';
import { supportContext } from './support-context.ts';
import type { ItemRecord, Poe2ReferenceData, SkillRecord } from '../theory-data.ts';
import type { Profile } from './types.ts';

function fixture<T>(path: string): T {
  return JSON.parse(
    readFileSync(new URL(`../../../../public/poe2/${path}.json`, import.meta.url), 'utf8'),
  ) as T;
}
const items = fixture<{ uniques: ItemRecord[] }>('items/items');
const skills = fixture<{ gems: SkillRecord[]; skillTypes: string[] }>('skills/data');
const data: Poe2ReferenceData = {
  catalog: { uniques: items.uniques } as Poe2ReferenceData['catalog'],
  skills: skills as Poe2ReferenceData['skills'],
  issues: [],
};
const lightningArrow = skills.gems.find((row) => row.name === 'Lightning Arrow') as SkillRecord;
const supports = skills.gems.filter((row) => row.kind === 'support') as SkillRecord[];
const voltaxic = items.uniques.find((row) => row.name === 'Voltaxic Rift')!;
const yoke = items.uniques.find((row) => row.name === 'Yoke of Suffering')!;

const encounter = { enemy: 0, penalty: 0 };
const beyond = items.uniques.find((row) => row.name === 'Beyond Reach')!;
const otherBow = items.uniques.find((row) => row.name === 'Widowhail')!;
const byName = (name: string) => supports.find((row) => row.name === name)!;
const setup = (ids = [voltaxic.id, yoke.id, beyond.id]) => {
  const plan = materializePlan({}, data, ids);
  assert.ok(plan.candidate, JSON.stringify(plan.rejected));
  const groups = prepareSkill([], lightningArrow, 1)!;
  const draft = { ...plan.candidate, weaponSet: 1, poe2Skills: groups };
  return activeProfile(lightningArrow, groups[0]!, draft);
};
const rank = (p: Profile, options: Parameters<typeof rankConceptSupports>[4] = {}) =>
  rankConceptSupports(p, supports, skills.skillTypes, encounter, options);
const row = (r: ReturnType<typeof rank>, name: string) =>
  r.rows.find((x) => x.support.name === name)!;
const pairs = (r: ReturnType<typeof rank>, replaceId?: string) =>
  conceptPackages(r.context, supports, skills.skillTypes, r.rows, replaceId, {
    items: data.catalog,
    skills: data.skills,
  });
function add(profile: Profile, name: string) {
  const check = checkLink(profile, byName(name), supports, skills.skillTypes);
  assert.equal(check.state, 'eligible', check.reasons.join(' '));
  const draft = { ...profile.draft, poe2Skills: [check.next!] };
  return activeProfile(lightningArrow, check.next!, draft);
}

test('same eligible Lightning Arrow projectile changes from Lightning to Chaos multi-ailment support mechanisms', () => {
  const first = setup([otherBow.id]),
    second = setup();
  assert.equal(first.skill, second.skill);
  assert.equal(first.statSet, second.statSet);
  assert.equal(first.definition, second.definition);
  assert.equal(first.group.level, second.group.level);
  assert.equal(first.group.weaponSet, second.group.weaponSet);
  const direct = rank(first, { requested: 'direct-lightning' }),
    ailments = rank(second);
  assert.equal(direct.context.goal, 'direct-lightning');
  assert.equal(ailments.context.goal, 'chaos-ailments');
  const directFocus = row(direct, 'Elemental Focus'),
    destructive = row(ailments, 'Elemental Focus');
  assert.equal(directFocus.status, 'eligible');
  assert.equal(destructive.status, 'eligible');
  assert.ok(direct.actionable.slice(0, 3).includes(directFocus));
  assert.match(directFocus.outcome, /Lightning component/);
  assert.match(directFocus.evidence.join(' '), /more Elemental Damage/);
  assert.match(destructive.conflicts.join(' '), /cannot inflict Elemental Ailments/);
  assert.ok(!ailments.actionable.includes(destructive));
  assert.ok(!ailments.context.profile.components.has('Lightning'));
  assert.ok(ailments.context.profile.components.has('Chaos'));
  assert.match(
    ailments.context.facts.join(' '),
    /Voltaxic Rift converts 100% of Lightning hit damage to Chaos/,
  );
  assert.match(
    ailments.context.facts.join(' '),
    /Yoke of Suffering rewards distinct elemental ailments/,
  );
  assert.equal(ailments.context.permission.get('freeze'), 'Beyond Reach');
  assert.equal(ailments.context.permission.get('shock'), 'Voltaxic Rift');
  const pyre = row(ailments, "Xoph's Pyre");
  assert.equal(pyre.status, 'eligible');
  assert.equal(pyre.role, 'enabler');
  assert.equal(ailments.actionable[0], pyre);
  assert.match(pyre.evidence.join(' '), /Contributes to Flammability and Ignite Magnitudes/);
  assert.match(pyre.inactive.join(' '), /Requires Fire damage/);
  assert.ok(!pyre.conflicts.length);
  assert.ok(!ailments.context.profile.components.has('Fire'));
  assert.notEqual(row(direct, "Xoph's Pyre").role, 'enabler');
  const radiance = row(ailments, "Esh's Radiance");
  assert.equal(radiance.role, 'damage');
  assert.match(radiance.inactive.join(' '), /already supplied by Voltaxic Rift/);
  assert.match(radiance.evidence.join(' '), /Lightning Damage as Extra Chaos/);
  assert.match(
    row(ailments, "Tul's Stillness").inactive.join(' '),
    /already supplied by Beyond Reach/,
  );
  assert.equal(row(ailments, 'Tremors').status, 'blocked');
  assert.ok(!ailments.actionable.some((r) => r.support.name.includes('Aftershock')));
  assert.equal(lightningArrow.recommendedSupportIds[0], byName('Chain I').id);
  assert.ok(!ailments.actionable.includes(row(ailments, 'Chain I')));
  const advisory = shortlist(recommend(second, supports, skills.skillTypes, encounter).ideas, {
    goal: 'balanced',
    tier: 5,
    includeSpecial: true,
  });
  assert.equal(advisory[0]!.support.id, pyre.support.id);
  assert.equal(advisory[0]!.state, 'conditional');
});

test('Pure Brutality is blocked when its remaining physical hit cannot inflict the inferred ailments', () => {
  const base = setup([otherBow.id, yoke.id]);
  const report = rank(base);
  const candidate = row(report, 'Pure Brutality');
  assert.equal(candidate.role, 'conflict');
  assert.match(
    candidate.conflicts.join(' '),
    /Removes every damage component that can inflict an ailment/,
  );
  assert.ok(!report.actionable.includes(candidate));

  const linked = rank(add(base, 'Pure Brutality'));
  assert.equal(linked.context.goal, 'ailments');
  assert.deepEqual([...linked.context.profile.components], ['Physical']);
  assert.equal(linked.context.permission.size, 0);
  assert.equal(linked.context.route.size, 0);
  assert.ok(!linked.actionable.includes(row(linked, 'Pure Brutality')));
});

test('bounded joint packages activate an otherwise inactive amplifier and replay costs and requirements', () => {
  const r = rank(setup(), { limits: { encounter: 'boss' } });
  assert.equal(row(r, 'Eternal Flame I').role, 'other');
  const pack = pairs(r).find((p) => p.rows[1].support.name === 'Eternal Flame I');
  assert.ok(pack);
  assert.equal(pack.rows[0].support.name, "Xoph's Pyre");
  assert.equal(pack.rows[1].role, 'amplifier');
  assert.equal(pack.sharedMechanic, 'Ignite');
  assert.match(pack.explanation, /Ignite route/);
  assert.match(pack.costs.join(' '), /120% cost multiplier/);
  assert.ok(
    pack.costs.some((line) =>
      /Verified (?:proposed upfront Mana per activation|upfront Mana cost is unavailable)/.test(
        line,
      ),
    ),
  );
  assert.match(pack.conditions.join(' '), /boss threshold/);
  assert.match(pack.conditions.join(' '), /reservation/);
  assert.deepEqual(pack.blocked, []);
  assert.match(pack.socketCost, /Needs 2 free sockets.*unlocked.*2\/5/);
  assert.doesNotMatch(pack.socketCost, /available|budgeted/);
  const budgeted = pairs(rank(setup(), { limits: { sockets: 2 } })).find(
    (p) => p.rows[1].support.name === 'Eternal Flame I',
  );
  assert.ok(budgeted);
  assert.match(budgeted.socketCost, /Uses 2 of 2 budgeted sockets.*2\/5/);
  assert.equal(pack.next.supportMetadata?.[pack.supportIds[0]]?.socket, 1);
  assert.equal(pack.next.supportMetadata?.[pack.supportIds[1]]?.socket, 2);
  assert.ok(!pairs(rank(setup(), { limits: { sockets: 1 } })).length);
  assert.equal(pairs(rank(setup([otherBow.id]), { requested: 'direct-lightning' })).length, 0);
});

test('an alternative Chaos hit without a Shock source can pair the permission with a magnitude amplifier', () => {
  const p = setup([otherBow.id, yoke.id]);
  const withChaos = add(p, 'Chaos Attunement');
  const r = rank(withChaos, { requested: 'chaos-ailments' });
  assert.equal(r.context.permission.get('shock'), 'Lightning hit');
  // Use the exact source type and group but remove the contributing Lightning
  // component for this isolated negative control.
  const chaosOnly = rank(
    { ...withChaos, components: new Set(['Physical']) },
    { requested: 'chaos-ailments' },
  );
  assert.equal(row(chaosOnly, "Esh's Radiance").role, 'enabler');
  const pack = pairs(chaosOnly).find((p) => p.supportIds.includes(byName('Overamplification').id));
  assert.ok(pack);
  assert.equal(pack.sharedMechanic, 'Shock');
  assert.match(pack.costs.join(' '), /reflected back to you/);
});

test('disabled links occupy sockets without supplying facts, replacement reports exact losses', () => {
  const p = add(setup(), 'Elemental Focus');
  const blocked = rank(p);
  assert.equal(row(blocked, 'Elemental Focus').status, 'linked');
  assert.ok(!blocked.actionable.length);
  const replacement = rank(p, { replaceId: byName('Elemental Focus').id });
  assert.equal(replacement.actionable[0]?.support.name, "Xoph's Pyre");
  assert.match(
    pairs(replacement, byName('Elemental Focus').id)[0]!.lostLines.join(' '),
    /25% more Elemental Damage/,
  );
  assert.match(
    pairs(replacement, byName('Elemental Focus').id)[0]!.conditions.join(' '),
    /Replacement removes this source effect/,
  );
  const disabled = structuredClone(p.group);
  disabled.supportMetadata![byName('Elemental Focus').id]!.enabled = false;
  const result = rank({ ...p, group: disabled });
  assert.equal(row(result, 'Elemental Focus').status, 'disabled');
  assert.equal(result.actionable[0]?.support.name, "Xoph's Pyre");
  assert.equal(
    result.actionable[0]?.link.next?.supportMetadata?.[byName("Xoph's Pyre").id]?.socket,
    2,
  );
  const unverified = structuredClone(p.group);
  unverified.supportMetadata![byName('Elemental Focus').id]!.verified = false;
  assert.equal(row(rank({ ...p, group: unverified }), 'Elemental Focus').status, 'unverified');
});

test('full sockets, legal replacement and a forbidden state are distinct from missing evidence', () => {
  let p = setup();
  for (const gem of ['Efficiency I', 'Rapid Attacks I', 'Mana Leech']) p = add(p, gem);
  assert.equal(checkLink(p, byName('Maim'), supports, skills.skillTypes).state, 'eligible');
  assert.equal(checkLink(p, byName('Cold Mastery'), supports, skills.skillTypes).state, 'unverified');
  for (const gem of ['Life Leech I', 'Deep Freeze']) p = add(p, gem);
  const full = rank(p);
  assert.equal(full.actionable.length, 0);
  assert.equal(row(full, "Xoph's Pyre").status, 'occupied');
  assert.equal(pairs(full).length, 0);
  const r = rank(p, { replaceId: byName('Mana Leech').id });
  const offer = row(r, "Xoph's Pyre");
  assert.equal(offer.status, 'eligible');
  assert.equal(offer.link.next?.supportMetadata?.[offer.support.id]?.socket, 3);
  assert.equal(pairs(r, byName('Mana Leech').id).length, 0);
  const excluded = rank(setup(), { limits: { forbid: ['state:ignite'] } });
  assert.match(row(excluded, "Xoph's Pyre").conflicts.join(' '), /limits prevents Ignite/);
  assert.ok(!excluded.actionable.includes(row(excluded, "Xoph's Pyre")));
});
test('Yoke payoff is reconstructed only from its adjacent split source rows', () => {
  const lines = sourceLines(yoke);
  const payoff = lines.filter((line) =>
    /Enemies take .* Damage for each Elemental Ailment type among your Ailments on them/i.test(
      line,
    ),
  );
  assert.equal(payoff.length, 1);
  assert.ok(!lines.some((line) => /^Implicits:/i.test(line)));
});

test('equipped unique identities are included in the piece set and infer the multi-ailment goal', () => {
  const pieces = conceptPieces(
    {
      weaponSet: 2,
      equipment: { amulet: { id: yoke.id, variantId: yoke.variantId, variant: yoke.variant } },
      weaponSets: {
        '1': {
          'main-hand': {
            id: voltaxic.id,
            variantId: voltaxic.variantId,
            variant: voltaxic.variant,
          },
        },
        '2': {
          'main-hand': {
            itemId: voltaxic.id,
            variantId: voltaxic.variantId,
            variant: voltaxic.variant,
          },
        },
      },
    },
    data,
  );
  assert.deepEqual(
    pieces.map((piece) => piece.id),
    [voltaxic.id, yoke.id].sort((a, b) => {
      const left = items.uniques.find((row) => row.id === a)!.name;
      const right = items.uniques.find((row) => row.id === b)!.name;
      return left.localeCompare(right, 'en') || a.localeCompare(b);
    }),
  );
  assert.equal(inferSupportGoal(pieces), 'chaos-ailments');
});

test('equipped items from an inactive weapon set do not leak into the selected concept', () => {
  const pieces = conceptPieces(
    {
      weaponSet: 1,
      equipment: { amulet: { id: yoke.id, variantId: yoke.variantId, variant: yoke.variant } },
      weaponSets: { '2': { 'main-hand': { id: voltaxic.id } } },
    },
    data,
  );
  assert.deepEqual(
    pieces.map((piece) => piece.id),
    [yoke.id],
  );
  assert.equal(inferSupportGoal(pieces), 'ailments');
});

test('an equipped versioned unique without saved variant identity cannot inherit catalog clauses', () => {
  const versioned = {
    ...voltaxic,
    variantId: 'current',
    variant: 'Current',
    variants: [
      { id: 'legacy', label: 'Legacy' },
      { id: 'current', label: 'Current' },
    ],
  } as ItemRecord;
  const versionedData = { ...data, catalog: { uniques: [versioned] } } as Poe2ReferenceData;
  const build = {
    weaponSet: 1,
    weaponSets: { '1': { 'main-hand': { id: voltaxic.id, name: 'Saved Voltaxic' } } },
  };
  const ambiguous = conceptPieces(build, versionedData);
  assert.equal(ambiguous.length, 1);
  assert.deepEqual(ambiguous[0]?.lines, []);
  assert.match(ambiguous[0]?.warning ?? '', /no saved variant identity/i);
  const saved = {
    ...build,
    weaponSets: {
      '1': {
        'main-hand': {
          id: voltaxic.id,
          name: 'Saved Voltaxic',
          explicit: [{ text: 'Saved exact explicit clause' }],
          implicit: [],
        },
      },
    },
  };
  const exact = conceptPieces(saved, versionedData);
  assert.deepEqual(exact[0]?.lines, ['Saved exact explicit clause']);
  assert.match(exact[0]?.warning ?? '', /only stored explicit and implicit clauses/i);
  const selectedCurrent = conceptPieces({}, versionedData, [voltaxic.id + '@current']);
  assert.equal(selectedCurrent.length, 1);
});

test('pinned passive variants contribute only their exact variant lines to the selected concept', () => {
  const passiveId = 'passive:route@63530';
  const variantData = {
    ...data,
    tree: {
      nodes: [
        {
          id: 'passive:route',
          name: 'Route',
          stats: ['Unselected base effect'],
          variantEffects: [
            {
              effectId: 63530,
              stats: [
                'Chaos Damage from Hits also Contributes to Flammability and Ignite Magnitudes',
              ],
            },
            {
              effectId: 63531,
              stats: ['Chaos Damage from Hits also Contributes to Freeze buildup'],
            },
          ],
        },
      ],
    },
  } as Poe2ReferenceData;
  const pieces = conceptPieces({}, variantData, [passiveId]);
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0]?.id, passiveId);
  assert.deepEqual(pieces[0]?.lines, [
    'Chaos Damage from Hits also Contributes to Flammability and Ignite Magnitudes',
  ]);
  assert.deepEqual(unresolvedPieceIds(variantData, ['passive:route@63532']), [
    'passive:route@63532',
  ]);
  const profile = setup();
  const ranked = rank(profile, {
    requested: 'chaos-ailments',
    pieces: conceptPieces(profile.draft, variantData, [passiveId]),
  });
  assert.equal(ranked.context.permission.get('ignite'), 'Route');
  assert.ok(ranked.context.sources.some((source) => source.id === passiveId));
});

test('linked exact quality lines participate in concept context only at the saved quality', () => {
  const support = structuredClone(byName('Chaos Attunement'));
  const definition = support.skillDefinitions.find((row) => row.supportRules)!;
  const statSet = definition.statSets[0]!;
  // The current Chaos Attunement record has maximum quality 0. This
  // synthetic quality-bearing variant exercises the otherwise absent rule.
  assert.equal(support.maxQuality, 0);
  support.maxQuality = 20;
  statSet.qualityLines = [
    { text: 'Chaos Damage from Hits also Contributes to Flammability and Ignite Magnitudes' },
  ];
  const base = setup();
  const group = {
    ...base.group,
    supports: [support.id],
    supportMetadata: {
      [support.id]: {
        socket: 1,
        level: 1,
        quality: 20,
        statSetId: statSet.id,
        verified: true,
      },
    },
  };
  const profile = { ...base, group };
  const context = supportContext(profile, [support], encounter, 'chaos-ailments', []);
  assert.ok(
    context.sources
      .find((row) => row.id === support.id)
      ?.lines.some((line) => /Flammability and Ignite/.test(line)),
  );
  const aboveMax = supportContext(
    profile,
    [{ ...support, maxQuality: 0 }],
    encounter,
    'chaos-ailments',
    [],
  );
  assert.ok(!aboveMax.sources.some((row) => row.id === support.id));
  const noQuality = supportContext(
    {
      ...profile,
      group: {
        ...group,
        supportMetadata: { [support.id]: { ...group.supportMetadata![support.id]!, quality: 0 } },
      },
    },
    [support],
    encounter,
    'chaos-ailments',
    [],
  );
  assert.ok(
    !noQuality.sources
      .find((row) => row.id === support.id)
      ?.lines.some((line) => /Flammability and Ignite/.test(line)),
  );
});

test('damage goal can expose an evidenced added-hit plus ailment-contribution package', () => {
  const r = rank(setup([otherBow.id, yoke.id]), { requested: 'damage' });
  const pack = pairs(r).find(
    (candidate) =>
      candidate.supportIds.includes(byName('Chaos Attunement').id) &&
      candidate.supportIds.includes(byName("Xoph's Pyre").id),
  );
  assert.ok(pack);
  assert.match(pack.explanation, /adds a Chaos hit component/);
  assert.notEqual(
    pack.rows.find((candidate) => candidate.support.name === "Xoph's Pyre")?.role,
    row(r, "Xoph's Pyre").role,
  );
});

test('linked support extra damage composes with active-set Voltaxic conversion without restoring Lightning', () => {
  const p = add(setup(), 'Chaos Attunement');
  const r = rank(p);
  assert.ok(!r.context.profile.components.has('Lightning'));
  assert.ok(r.context.profile.components.has('Chaos'));
  assert.equal(r.context.permission.get('shock'), 'Voltaxic Rift');
  assert.ok(
    r.context.sources
      .find((source) => source.id === byName('Chaos Attunement').id)
      ?.lines.some((line) => /Gain 20% of Damage as extra Chaos Damage/i.test(line)),
  );
});

test('replacing the only linked Chaos-hit enabler removes its route before ranking replacements', () => {
  const p = add(setup([otherBow.id, yoke.id]), 'Chaos Attunement');
  const replaceId = byName('Chaos Attunement').id;
  assert.ok(rank(p, { requested: 'chaos-ailments' }).context.profile.components.has('Chaos'));
  const replacement = rank(p, { requested: 'chaos-ailments', replaceId });
  assert.ok(!replacement.context.profile.components.has('Chaos'));
  const pyre = row(replacement, "Xoph's Pyre");
  assert.equal(pyre.status, 'eligible');
  assert.ok(pyre.inactive.length > 0);
  assert.equal(pyre.role, 'other');
  assert.ok(!replacement.actionable.includes(pyre));
  assert.ok(!replacement.context.linked.some((support) => support.name === 'Chaos Attunement'));
});

test('unknown raw source IDs stay explicit and do not invent a mechanic', () => {
  assert.deepEqual(unresolvedPieceIds(data, ['local:missing-item']), ['local:missing-item']);
  assert.equal(conceptPieces({}, data, ['local:missing-item']).length, 0);
});

test('source-listed provenance cannot outrank a stronger supported fit in the advisor shortlist', () => {
  const sourceListed = supports.find((row) =>
    lightningArrow.recommendedSupportIds.includes(row.id),
  )!;
  const nonSource = supports.find((row) => row.name === 'Elemental Focus')!;
  const make = (support: SkillRecord, sourcePick: boolean, multiplier: number): Advice => ({
    support,
    sourcePick,
    lines: [],
    multiplier,
    link: { state: 'eligible', reasons: [] },
    benefits: [{ goal: 'damage', line: 'Supported effect', why: 'Exact selected goal.' }],
    reasons: [],
    tradeoffs: [],
    uncertain: [],
    blocked: [],
  });
  const result = shortlist([make(sourceListed, true, 150), make(nonSource, false, 100)], {
    goal: 'damage',
    tier: 5,
    includeSpecial: false,
  });
  assert.equal(result[0]?.support.id, nonSource.id);
});

test('an unresolved enabled link explains an empty list, replacement rechecks the rest of the group', () => {
  const exact = add(setup(), 'Elemental Focus');
  const id = byName('Elemental Focus').id;
  const group = structuredClone(exact.group);
  delete group.supportMetadata![id]!.quality;
  const profile = { ...exact, group };
  const missing = rank(profile);
  assert.deepEqual(missing.unresolved, [{ id, name: 'Elemental Focus', missing: false }]);
  assert.equal(missing.actionable.length, 0);
  assert.equal(row(missing, 'Elemental Focus').status, 'unverified');
  assert.equal(missing.context.bans.size, 0);
  const swap = rank(profile, { replaceId: id });
  assert.deepEqual(swap.unresolved, []);
  assert.equal(swap.actionable[0]?.support.name, "Xoph's Pyre");
  assert.equal(group.supports?.[0], id);
});

test('a Lightning hit is not proof that Chaos contributes to Shock, and two inputs still count as one Shock', () => {
  const base = setup([otherBow.id]);
  const lightning = rank(base, { requested: 'chaos-ailments' });
  assert.equal(lightning.context.missingInput, true);
  assert.equal(lightning.context.permission.get('shock'), 'Lightning hit');
  assert.equal(lightning.context.route.size, 0);
  const bridge = row(lightning, "Esh's Radiance");
  assert.equal(bridge.role, 'enabler');
  assert.equal(lightning.actionable[0], bridge);
  assert.match(bridge.evidence.join(' '), /Lightning Damage as Extra Chaos Damage/);
  assert.match(bridge.evidence.join(' '), /Contributes to Shock Chance/);
  assert.match(bridge.outcome, /Shock counts once/);
  assert.notEqual(row(lightning, 'Electrocute').role, 'enabler');
  const after = rank(add(base, "Esh's Radiance"), { requested: 'chaos-ailments' });
  assert.equal(after.context.missingInput, false);
  assert.equal(after.context.route.get('shock'), "Esh's Radiance");
  assert.equal(after.context.byInput.get('Lightning')?.get('shock'), 'Lightning hit');
  assert.equal(after.context.permission.size, 1);
  assert.equal(row(after, "Tul's Stillness").role, 'enabler');
  const any = rank(base, { requested: 'ailments' });
  assert.equal(row(any, 'Electrocute').role, 'enabler');
});
