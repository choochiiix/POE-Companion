import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUGMENT_RULES } from '../poe2/augment-rules.ts';
import { validateCanonicalAugmentTarget } from '../poe2/augments.ts';
import { createEngine, parseCatalog, SeededRng, type Engine, type Rarity } from '../poe2/engine.ts';
import { parseRecipe, prepareRecipe, recipeFromSession, validateRecipe, type SavedRecipe, type SimulationTarget } from '../poe2/recipe.ts';
import { simulateRecipe } from '../poe2/recipe-simulation.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { actionIdentity, choose, reroll, reveal } from '../poe2/workshop.ts';
import { destabiliser, soulCores } from '../poe2/cores.ts';
import { effectiveModifierValues } from '../poe2/objective.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const engineFor = (name: string) => createEngine(catalog, catalog.bases.find(b => b.name === name)!);
const belt = engineFor('Rawhide Belt');
const settings = { name: 'Source round trip', anyTier: false, anyTarget: false, targets: [] };
function writeRecipe(session: CraftSession, engine = belt, initialRarity: Rarity = 'rare', targets: SimulationTarget[] = []) {
  return recipeFromSession({ session, engine, initialRarity, seed: 42 }, { ...settings, targets });
}
const parse = (v: unknown) => parseRecipe(JSON.stringify(v));
function verify(original: CraftSession, recipe: SavedRecipe) {
  const run = prepareRecipe(catalog, parse(recipe))();
  assert.notEqual(run.stop?.kind, 'rejected', run.stop?.reason);
  assert.deepEqual(run.session.item, original.item);
  assert.deepEqual(run.session.history, original.history);
  assert.deepEqual(run.session.spentById, original.spentById);
  for (let i = 0; i <= original.step; i++) {
    const a = original.checkpoint(i), b = run.session.checkpoint(i);
    assert.deepEqual(a.activeOmens, b.activeOmens);
    assert.equal(a.rng.next(), b.rng.next());
  }
  return run;
}

test('v2 records stable Well priorities without exporting hidden values or selection tokens', () => {
  const live = startWorkshop(belt, 85, 42, 'rare');
  live.toggleOmen('Omen of Light');
  assert.ok(live.apply('Preserved Collarbone').ok);
  live.toggleOmen('Omen of Abyssal Echoes');
  assert.ok(live.apply(reveal).ok);
  assert.ok(live.apply(reroll).ok);
  const option = live.item.pending!.options[1]!;
  const pendingRecipe = writeRecipe(live);
  assert.doesNotMatch(JSON.stringify(pendingRecipe), /"values"|offerId|options|implicitRolls/);
  assert.equal(verify(live, pendingRecipe).stop?.kind, 'choice');
  assert.ok(live.apply(choose, option.id).ok);
  const mod = belt.byId.get(option.modId)!;
  const stat = mod.stats[0]!;
  const target = { modId: mod.id, statId: stat.id, priority: 'Required' as const, minimum: Math.min(stat.min!, stat.max!) };
  const recipe = writeRecipe(live, belt, 'rare', [target]);
  assert.equal(recipe.version, 2);
  assert.deepEqual(recipe.steps[3]?.choice?.modIds, [option.modId]);
  assert.deepEqual(recipe.summarySpend, live.spentById);
  assert.deepEqual(recipe.activeOmens, [actionIdentity('Omen of Light')]);
  assert.equal(verify(live, recipe).stop, undefined);
  const batch = simulateRecipe(catalog, recipe, 30);
  assert.equal(batch.trials[0]!.success, true);
  assert.deepEqual(batch.trials[0]!.spent, live.spentById);
  assert.ok(batch.unavailable > 0);
  assert.equal(batch.completed + batch.rejected + batch.unavailable + batch.failed, 30);
  const interactive = { ...recipe, steps: [...recipe.steps.slice(0, 3), { currency: choose }] };
  const paused = simulateRecipe(catalog, interactive, 3);
  assert.equal(paused.unavailable, 3);
  assert.equal(paused.successes, 0);
  assert.equal(paused.trials[0]!.stop?.step, 3);
  assert.deepEqual(prepareRecipe(catalog, interactive)().session.item, live.checkpoint(3).item);
});

test('legacy actions, old labels, and empty recipes read safely and never trust a spend summary', () => {
  const v1 = { version: 1, game: 'poe2', patch: catalog.patch, baseId: belt.base.id,
    seed: 42, itemLevel: 85, steps: [{ currency: 'transmutation' },
      { currency: 'regal', omen: 'Omen of Sinistral Coronation' }], targets: [],
    summarySpend: { bogus: 999 } };
  const recipe = parse(v1);
  assert.deepEqual(recipe.summarySpend, { transmutation: 1, regal: 1, 'Omen of Sinistral Coronation': 1 });
  assert.equal(prepareRecipe(catalog, recipe)().session.step, 2);
  assert.equal(prepareRecipe(catalog, parse({ ...v1, steps: [] }))().session.step, 0);
  assert.throws(() => parse({ ...v1, steps: [{ currency: 'alchemy', omen: 'Omen of Light' }] }));
  assert.throws(() => parse({ ...v1, steps: [{ currency: 'unknown' }] }));
  assert.throws(() => parseRecipe('⚒'.repeat(40_000)), /100 KB/);
});

test('explicit socket choices and replacements replay canonically and reject identical entries', () => {
  const engine = createEngine(catalog, catalog.bases.find(b => b.itemClass === 'Bow')!);
  const live = startWorkshop(engine, 100, 42);
  assert.ok(live.apply('artificer').ok);
  const ids = Object.keys(AUGMENT_RULES).filter(id => validateCanonicalAugmentTarget(live.item, 0, id).ok);
  live.socket(ids[0]!, 0);
  assert.throws(() => live.socket(ids[0]!, 0), /already/);
  live.socket(ids[1]!, 0);
  const recipe = writeRecipe(live, engine, 'normal');
  assert.equal(recipe.steps[1]?.socketIndex, 0);
  assert.equal(verify(live, recipe).stop, undefined);
  assert.throws(() => parse({ ...recipe, steps: [{ currency: ids[1], socketIndex: 0, effects: ['forged'] }] }));
  const missing = prepareRecipe(catalog, { ...recipe, steps: recipe.steps.slice(1) })();
  assert.equal(missing.stop?.kind, 'rejected');
  assert.deepEqual(missing.session.spentById, {});
});

test('v2 preserves validated reference rolls and the two independent recombination inputs', () => {
  const reference = startWorkshop(belt, 85, 37, 'rare').item;
  const copy = new CraftSession(belt, reference, new SeededRng(42));
  assert.ok(copy.apply('divine').ok);
  const snapshot = recipeFromSession({ session: copy, engine: belt, initialRarity: 'rare', seed: 42, reference }, settings);
  assert.ok(snapshot.reference && !('base' in snapshot.reference));
  verify(copy, snapshot);
  const other = startWorkshop(belt, 85, 2, 'rare');
  const primary = startWorkshop(belt, 85, 42, 'rare');
  const combined = primary.recombine(other.item, { primary: [0], secondary: [0] });
  assert.ok(combined.ok, combined.ok ? '' : combined.reason);
  const recipe = writeRecipe(primary);
  const restored = verify(primary, recipe);
  assert.equal(restored.stop?.kind, primary.item.special?.destroyed ? 'failed' : undefined);
  assert.deepEqual(restored.session.spent, {});
  assert.throws(() => validateRecipe(catalog, parse({ ...snapshot, reference: { ...snapshot.reference, itemLevel: 1 } })));
  assert.throws(() => parse({ ...snapshot, reference: { ...snapshot.reference, pending: {} } }));
  assert.throws(() => parse({ ...snapshot, rules: 'other' }));
  assert.throws(() => parse({ ...snapshot, steps: [{ currency: 'divine' }] }));
});

test('attempting to inject a special source or forged Well record fails before any work', () => {
  const live = startWorkshop(belt, 85, 42, 'rare');
  const recipe = writeRecipe(live);
  const steps = [
    { currency: choose, selection: 'saved-token' },
    { currency: choose, choice: { kind: 'first' } },
    { currency: actionIdentity('annulment'), armed: ['Omen of Light'] },
    { currency: actionIdentity('annulment'), armed: Array(2).fill(actionIdentity('Omen of Light')) },
    { currency: actionIdentity('Preserved Collarbone'), input: { ...live.item } },
  ];
  for (const step of steps) assert.throws(() => parse({ ...recipe, steps: [step] }));
  assert.throws(() => validateRecipe(catalog, { ...recipe, steps: [
    { currency: choose, choice: { kind: 'priority', modIds: ['not-in-this-base'] } },
  ] }));
});

test('portable assumptions and trial summaries are derived even after tampering', () => {
  const s = startWorkshop(belt, 85, 42, 'rare');
  assert.ok(s.apply('Preserved Collarbone').ok);
  assert.ok(s.apply(reveal).ok);
  const recipe = writeRecipe(s);
  assert.ok(recipe.sampling?.some(note => note.includes('Well odds are unknown')));
  const imported = parse({ ...recipe, summarySpend: {}, sampling: ['Guaranteed profit'] });
  assert.deepEqual(imported.sampling, recipe.sampling);
  assert.deepEqual(imported.summarySpend, s.spentById);
  assert.throws(() => parse({ ...recipe, sampling: { customOdds: 100 } }), /Invalid/);
  const result = simulateRecipe(catalog, imported, 7);
  assert.deepEqual(result.sampling, imported.sampling);
  assert.equal(result.completed, 0);
  assert.equal(result.successes, 0);
  assert.equal(result.unavailable, 7);
  assert.deepEqual(result.spend, [{ id: actionIdentity('Preserved Collarbone'),
    minimum: 1, maximum: 1, mean: 1, median: 1, total: 7 }]);
});

test('a missing initial roll pool rejects every seed without spending or suppressing catalog errors', () => {
  const template = startWorkshop(belt, 85, 42, 'rare');
  assert.ok(template.apply('annulment').ok);
  const recipe = { ...writeRecipe(template), baseId: engineFor('Ethereal Blade').base.id };
  const result = simulateRecipe(catalog, recipe, 5);
  assert.equal(result.rejected, 5);
  assert.equal(result.completed, 0);
  assert.ok(result.trials.every(t => t.stop?.step === -1 && !Object.keys(t.spent).length && !t.success));
  assert.ok(result.spend.every(row => !row.total && !row.median && !row.mean));
  assert.throws(() => simulateRecipe(catalog, { ...recipe, patch: 'unsupported' }, 3), /snapshot/);
});

test('replay continues after Ticaba destroys its separate Soul Core input', () => {
  const source = soulCores.find(core => core.name === 'Soul Core of Ticaba')!;
  const live = startWorkshop(belt, 85, 5, 'normal');
  const destroyed = live.apply(destabiliser, source.id);
  assert.ok(destroyed.ok && destroyed.outcome === 'failure');
  const alchemy = live.apply('Orb of Alchemy');
  assert.ok(alchemy.ok, alchemy.ok ? '' : alchemy.reason);
  const recipe = recipeFromSession({ session: live, engine: belt, initialRarity: 'normal', seed: 5 }, settings);
  const replay = prepareRecipe(catalog, recipe)();
  assert.equal(replay.stop, undefined);
  assert.equal(replay.session.history.length, 2);
  assert.deepEqual(replay.session.item, live.item);
  assert.deepEqual(replay.session.history, live.history);
  assert.deepEqual(replay.session.spentById, live.spentById);

  const oneStep = prepareRecipe(catalog, { ...recipe, steps: recipe.steps.slice(0, 1) })();
  assert.equal(oneStep.stop?.kind, 'failed');
  assert.equal(oneStep.session.step, 1);
});

test('recipe scoring uses Sanctification values below and above original rolls', () => {
  const rawhide = engineFor('Rawhide Belt');
  const sanctified = startWorkshop(rawhide, 85, 3, 'rare');
  sanctified.toggleOmen('Omen of Sanctification');
  assert.ok(sanctified.apply('Divine Orb').ok);
  const life = sanctified.item.modifiers.find(mod => mod.id === 'IncreasedLife6')!;
  const sanctTarget = { modId: life.id, statId: 'base_maximum_life', priority: 'Required' as const, minimum: 89 };
  const sanctRecipe = recipeFromSession({ session: sanctified, engine: rawhide, initialRarity: 'rare', seed: 3 },
    { ...settings, targets: [sanctTarget] });
  const sanctRun = prepareRecipe(catalog, sanctRecipe)();
  assert.equal(sanctRun.session.item.sanctification?.rolls.find(row => row.scope === 'explicit' && row.modifierId === life.id)?.multiplierPercent, 81);
  assert.equal(simulateRecipe(catalog, sanctRecipe, 1).successes, 0);

  const amplified = Array.from({ length: 64 }, (_, seed) => {
    const session = startWorkshop(rawhide, 85, seed, 'rare');
    session.toggleOmen('Omen of Sanctification');
    if (!session.apply('Divine Orb').ok) return undefined;
    const roll = session.item.sanctification?.rolls.find(row => row.scope === 'explicit' && row.multiplierPercent > 100);
    if (!roll) return undefined;
    const statId = Object.keys(roll.values)[0]!;
    const value = effectiveModifierValues(rawhide, session.item, roll.index)[statId];
    const raw = session.item.modifiers[roll.index]!.values[statId];
    if (value === undefined || raw === undefined || value <= raw) return undefined;
    const target = { modId: roll.modifierId, statId, priority: 'Required' as const, minimum: value };
    const recipe = recipeFromSession({ session, engine: rawhide, initialRarity: 'rare', seed },
      { ...settings, targets: [target] });
    return { recipe, session, value };
  }).find(Boolean);
  assert.ok(amplified, 'find a seeded Sanctification result above 100%');
  const amplifiedRow = amplified!.session.item.sanctification!.rolls.find(row => row.scope === 'explicit' &&
    row.multiplierPercent > 100 && row.modifierId === amplified!.recipe.targets[0]!.modId)!;
  const amplifiedStat = amplified!.recipe.targets[0]!.statId;
  assert.ok(amplified!.value > amplified!.session.item.modifiers[amplifiedRow.index]!.values[amplifiedStat]!);
  assert.equal(simulateRecipe(catalog, amplified!.recipe, 1).successes, 1);

  const ring = engineFor('Iron Ring');
  const catalysed = startWorkshop(ring, 85, 6, 'rare');
  for (let i = 0; i < 20; i++) assert.ok(catalysed.apply('Flesh Catalyst').ok);
  const ringLife = catalysed.item.modifiers.find(mod => mod.id === 'IncreasedLife1')!;
  const catalystTarget = { modId: ringLife.id, statId: 'base_maximum_life', priority: 'Required' as const, minimum: 22 };
  const catalystRecipe = recipeFromSession({ session: catalysed, engine: ring, initialRarity: 'rare', seed: 6 },
    { ...settings, targets: [catalystTarget] });
  assert.equal(ringLife.values.base_maximum_life, 19);
  assert.equal(simulateRecipe(catalog, catalystRecipe, 1).successes, 1);
});
