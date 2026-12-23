// End-to-end scenarios. These sample real, serializable inputs, never preapproved outcomes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog, withWorkshopTargets, SeededRng, validateItem, siblingEngine,
  affixCapacity, eligibleMods, previewSocket } from '../crafting-engine/poe2/engine.ts';
import { CraftSession, startWorkshop } from '../crafting-engine/poe2/session.ts';
import { adorned, vaalCultivationOrb } from '../crafting-engine/poe2/cultivation.ts';
import { omenReason, omenTargets, previewWorkshop, orbName, actionKey, reveal, choose, instill, reforge,
  actionIdentity } from '../crafting-engine/poe2/workshop.ts';
import { chancePoolForBase } from '../crafting-engine/poe2/special.ts';
import { isRareEssence } from '../crafting-engine/poe2/essences.ts';
import { qualityNames } from '../crafting-engine/poe2/quality.ts';
import { AUGMENT_RULES } from '../crafting-engine/poe2/augment-rules.ts';
import { gearGrants, uniqueGrants } from '../crafting-engine/poe2/grants.generated.ts';
import { createUniqueInput, recipesForMaterial, runeforgeRecipes } from '../crafting-engine/poe2/runeforge.ts';
import { soulCores } from '../crafting-engine/poe2/cores.ts';
import { getWorkshopTargetKind } from '../crafting-engine/poe2/targets.ts';
import { emotionCurrencies, emotionInstillRecipes, findInstillRecipe } from '../crafting-engine/poe2/distillation.ts';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
export const catalog = withWorkshopTargets(parseCatalog(read('renderer/public/poe2/items/items.json')),
  read('renderer/public/poe2/crafting/targets.json'));
export const currencies = read('renderer/public/poe2/currency/catalog.json').currencies;
const engines = new Map();
function engineFor(base) {
  if (!engines.has(base.id)) engines.set(base.id, createEngine(catalog, base));
  return engines.get(base.id);
}
const groups = new Map();
for (const base of catalog.bases) {
  if (base.itemClass.startsWith('Heist')) continue;
  // Separate all eight Jewel families and ordinary / Kalguuran target types.
  const group = base.itemClass === 'Jewel' ? base.name : base.itemClass +
    (base.tags.includes('runeforged') && base.itemClass.includes('Skill Gem') ? ' (Kalguuran)' : '');
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push(base);
}
const representative = [...groups].flatMap(([, bases]) => {
  const first = bases.find(b => b.modPool.length) ?? bases[0];
  return [first];
});
const byBaseId = new Map(catalog.bases.map(b=>[b.id,b]));
const essenceCases = new Map();
for(const row of read('crafting-engine/poe2/essence-runtime-audit.json').targetModifierMatrix) {
  const bases = essenceCases.get(row.essenceName) ?? new Set();
  const classes = new Set();
  for (const [id] of row.positiveBaseVariants) {
    const base = byBaseId.get(id);
    if (!classes.has(base.itemClass)) {
      bases.add(base);
      classes.add(base.itemClass);
    }
  }
  essenceCases.set(row.essenceName,bases);
}
const ancientsInputs = catalog.bases.filter(b => b.itemClass === 'Focus' && !b.tags.includes('runeforged'));
const chances = catalog.bases.filter(b => chancePoolForBase(b).length);
const granted = [
  ...catalog.bases.filter(b => gearGrants[b.id]).map(base => ({ base })),
  ...catalog.uniques.filter(u => uniqueGrants[u.id]).map(unique => ({ base: byBaseId.get(unique.baseId), unique })),
];
const belt = catalog.bases.find(b => b.name === 'Rawhide Belt');
const seeds = [42, 7, 19, 23, 100, 129, 942, 504];
const normal = 'normal', magic = 'magic', rare = 'rare', thin = 'rare-two', single = 'rare-one';
const stages = new Map();
const identity = (m) => m?.instanceId ?? m?.id;
function prepare(base, level, seed, shape) {
  if (level < (base.dropLevel ?? 1)) return;
  const key = [base.id, level, seed, shape].join('|');
  if (stages.has(key)) return stages.get(key);
  const engine = engineFor(base);
  const s = startWorkshop(engine, level, seed);
  if (shape !== normal) {
    const steps = shape === rare ? ['alchemy'] : shape === magic ? ['transmutation']
      : shape === thin ? ['transmutation', 'regal'] : ['transmutation', 'regal', 'annulment'];
    for (const step of steps) {
      const result = s.apply(step);
      if (!result.ok) {
        assert.notEqual(result.code, 'invalid-outcome', JSON.stringify([key, step, result.reason]));
        stages.set(key, null);
        return;
      }
    }
  }
  stages.set(key, s);
  return s;
}

const reducedItem = ({base,...state}) => ({baseId:base.id, ...state});
function snapshot(s) {
  return {item:reducedItem(s.item), step:s.step, spent:s.spentById, armed:s.activeOmens,
    stream:s.checkpoint().rng.next(), redo:s.canRedo};
}
function checkReject(s, key, selection) {
  const before = snapshot(s);
  const failed = s.apply(key, selection);
  assert.equal(failed.ok, false, 'Unexpectedly accepted ' + key);
  assert.deepEqual(snapshot(s), before, 'Rejected step changed state: ' + key);
  return {baseId:s.item.base.id, rarity:s.item.rarity, action:actionIdentity(key), code:failed.code, reason:failed.reason};
}
function negative(c) {
  if (c.category === 'Omens') {
    const s = startWorkshop(engineFor(belt), 85, 99);
    const blocked = omenReason(c.name, [], s.item);
    if (blocked) {
      const initial = snapshot(s);
      assert.throws(() => s.toggleOmen(c.id));
      assert.deepEqual(snapshot(s), initial);
      return {action:c.id, code:'unsupported', reason:blocked};
    }
    s.toggleOmen(c.id);
    const duplicate = omenReason(c.name, s.activeOmens, s.item);
    assert.ok(duplicate);
    const reason = previewWorkshop(s.engine, s.item, 'alchemy', [c.id, c.id]);
    assert.equal(reason.code, 'incompatible-omen');
    const rejected = checkReject(s, c.id);
    return {...rejected, duplicate};
  }
  // Wrong class, rarity, missing secondary input, absent roll, or irreversible state.
  for (const b of [belt, ...representative]) for (const form of [normal, rare]) {
    const fixture = prepare(b, 85, 99, form);
    if (!fixture) continue;
    const {reason} = previewWorkshop(fixture.engine, fixture.item, c.id);
    if (reason) return checkReject(fixture.fork(), c.id);
  }
  const s = startWorkshop(engineFor(belt),85,99);
  assert.ok(s.apply(c.id).ok);
  return checkReject(s,c.id);
}

function primary(c) {
  const trigger = omenTargets.get(c.name);
  if (trigger === 'crystallisation') return ['Perfect Essence of Haste','Perfect Essence of the Body',
    'Perfect Essence of Opulence','Runic Alloy','Prismatic Alloy'];
  if (trigger === 'bone' || trigger === reveal || c.name === 'Omen of Light')
    return currencies.filter(row => row.category === 'Abyssal materials' && row.name.startsWith('Preserved')).map(row=>row.id);
  return [trigger ?? c.id];
}
function shapeFor(c, trigger) {
  const name = orbName(trigger);
  if (/Thaumaturgic|Jeweller|Transmutation|Alchemy|Artificer|Chance|Mirror|Hinekora/.test(name) ||
      ['Catalysts','Skill gem','Quality'].includes(c.category)) return [normal];
  if (/Regal|Augmentation/.test(name)) return [magic];
  if (c.name === 'Omen of the Blessed') return [rare,magic,normal];
  if (c.category === 'Essences') return isRareEssence(name) ? [thin, rare, single] : [magic];
  if (c.category === 'Distilled emotions') return [single];
  if (['Fluxes','Alloys'].includes(c.category) || c.name.endsWith('Crystallisation')) return [thin,rare,single];
  if (name.includes('Exalted') || name.includes('Annulment')) return [thin,rare];
  if (/Divine/.test(name)) return [rare,magic,normal];
  if (name.includes('Vaal Orb')) return [rare,magic,normal];
  if (c.category === 'Abyssal materials' || c.category === 'Omens') return [thin,rare,single];
  if (c.name === 'Orb of Extraction') return [normal];
  if (c.name === 'Core Destabiliser') return [normal];
  return [rare];
}

function sourceUnique(recipe) {
  const engine=engineFor(byBaseId.get(recipe.from));
  if (engine.uniques.find(u=>u.id===recipe.uniqueId).baseId === recipe.from) {
    const stream=new SeededRng(42);
    return new CraftSession(engine,createUniqueInput(engine,recipe.uniqueId,100,stream),stream);
  }
  const predecessor=runeforgeRecipes.find(r=>r.to===recipe.from && r.from && r.uniqueId===recipe.uniqueId);
  assert.ok(predecessor, 'Missing first step in chained recipe ' + recipe.id);
  const s=sourceUnique(predecessor);
  assert.ok(s.apply(predecessor.costs[0][0],predecessor.id).ok);
  return s;
}
function* forgeInputs(c) {
  const seen = new Set();
  for (const recipe of recipesForMaterial(c.id)) {
    const base = catalog.bases.find(b => b.id === recipe.from) ?? belt;
    const out = catalog.bases.find(b=>b.id === recipe.to);
    const target = !recipe.from ? 'Starlit Ore → ' + out.itemClass :
      (recipe.uniqueId ? 'Unique ' : '') + base.itemClass;
    if (seen.has(target)) continue;
    seen.add(target);
    const engine = engineFor(base);
    const s = recipe.uniqueId && recipe.from ? sourceUnique(recipe)
      : startWorkshop(engine,100,42);
    yield {s, key:c.id, selection:recipe.id, seed:42, form:recipe.uniqueId && recipe.from ? 'unique' : normal, target};
  }
}
function* instils(c) {
  if (c.category !== 'Distilled emotions') return;
  const eligible = emotionCurrencies.filter(row=>row.target==='both');
  if (!eligible.some(x=>x.id===c.id)) return;
  const names = new Map(eligible.map(x=>[x.name.replaceAll(' ',''),x.id]));
  const recipe = emotionInstillRecipes.find(r => r.emotions.some(e=>names.get(e)===c.id));
  if (!recipe) return;
  const selection = recipe.emotions.map(e=>names.get(e));
  assert.equal(findInstillRecipe(selection)?.id,recipe.id);
  const b = representative.find(b => b.itemClass === 'Amulet');
  yield {s:startWorkshop(engineFor(b),85,42), key:instill, selection, seed:42, form:normal,target:'Amulet'};
}

function* inputs(c, seen) {
  if (c.category === 'Runeforging') { yield* forgeInputs(c); return; }
  if (c.category === 'Omens' && omenReason(c.name)) return;
  if (c.category === 'Distilled emotions') yield* instils(c);
  if (c.id === vaalCultivationOrb) {
    const e = engineFor(byBaseId.get(adorned.baseId));
    const jewel = createUniqueInput(e, adorned.uniqueId, 85, new SeededRng(42 ^ 0xba7d));
    yield { s:new CraftSession(e,jewel,new SeededRng(42)), key:c.id, seed:42,
      form:'Corrupted The Adorned', target:'Diamond · The Adorned' };
    return;
  }
  if (c.name === 'Core Destabiliser') {
    for (const r of soulCores.filter(r=>r.coreTier))
      yield {s:startWorkshop(engineFor(belt),85,42),key:c.id,selection:r.id,seed:42,form:normal,target:'Soul Core tier '+r.coreTier};
    return;
  }
  if (c.name === 'Essence of Delirium') return;
  if (c.name === 'Perfect Flux' || c.name.includes('Jeweller')) {
    for (const { base, unique } of granted) {
      const coverageKey = unique?.id ?? base.id;
      const e = engineFor(base);
      const level = Math.max(base.dropLevel ?? 1, c.name === 'Perfect Flux' ? 60 : 1);
      for (const seed of seeds) {
        const stream = new SeededRng(seed);
        const s = unique ? new CraftSession(e, createUniqueInput(e, unique.id, level, stream), stream)
          : startWorkshop(e, level, seed);
        if (previewWorkshop(e, s.item, c.id).reason) continue;
        yield { s, key: c.id, seed, form: unique ? 'unique' : normal, coverageKey,
          target: unique ? 'Unique · ' + unique.name : base.itemClass };
        if (seen.has(coverageKey)) break;
      }
    }
    if (c.name === 'Perfect Flux') return;
  }
  const targets = essenceCases.get(c.name) ?? (c.name === 'Omen of the Ancients' ? ancientsInputs : c.name.endsWith('Chance') ? chances : representative);
  for (const base of targets) {
    const target = base.itemClass === 'Jewel' ? base.name : base.itemClass +
      (base.itemClass.includes('Skill Gem') && base.tags.includes('runeforged') ? ' (Kalguuran)' : '');
    const coverageKey = targets === chances || targets === ancientsInputs ? base.id : target;
    if(seen.has(coverageKey)) continue;
    const level = c.name.startsWith('Gnawed ') ? 64 : 85;
    const times = c.category === 'Forgemarks' ? [85,35] : [level];
    const gem = getWorkshopTargetKind({base})==='gem';
    if (c.category==='Distilled emotions' && base.itemClass!=='Jewel') continue;
    if (c.category==='Skill gem' && c.name!=='Perfect Flux' && !gem) continue;
    if (c.name.startsWith('Thaumaturgic') && !base.tags.includes('runeforged')) continue;
    if (c.name.startsWith('Omen of Chaotic') && base.itemClass!=='Map') continue;
    if (c.name === 'Vaal Siphoner' && !['Amulet','Ring'].includes(base.itemClass)) continue;
    if (c.name.includes('Catalysing Exaltation') && !['Amulet','Ring'].includes(base.itemClass)) continue;
    const engine = engineFor(base);
    nextKey: for (const key of primary(c)) {
      if (seen.has(coverageKey)) break;
      const evolve = c.name === 'Omen of Light' || c.name === 'Omen of Abyssal Echoes';
      const corrupt = c.name === 'Vaal Siphoner' || c.name.includes('of Sacrifice') || c.name === "Architect's Orb";
      const broad = corrupt || targets===chances || c.category==='Fluxes' || c.category==='Forgemarks' || c.category==='Omens';
      for (const form of shapeFor(c,key)) for (const ilvl of times) {
        if (form !== normal && (!affixCapacity(base,form===magic?magic:rare) || !base.modPool.length)) continue;
        const count = broad ? seeds.length : c.category==='Essences' || c.category==='Alloys' ? 3 : 2;
        for (const seed of seeds.slice(0,count)) {
          const staged = prepare(base,ilvl,seed,form);
          if (!staged) continue;
          let s = staged;
          let action=key;
          if (evolve) {
            if (previewWorkshop(engine,s.item,key).reason) break;
            s=staged.fork();
            assert.ok(s.apply(key).ok);
            if (c.name === 'Omen of Light') {
              assert.ok(s.apply(reveal).ok);
              assert.ok(s.apply(choose,s.item.pending.options[0].id).ok);
              action = 'annulment';
            } else action=reveal;
          }
          if (c.name.includes('Catalysing Exaltation')) {
            s=staged.fork();
            assert.ok(s.apply('Flesh Catalyst').ok);
          }
          if (corrupt) {
            if (previewWorkshop(engine,s.item,'Vaal Orb').reason) break;
            s=staged.fork();
            s.toggleOmen('Omen of Corruption');
            const result = s.apply('Vaal Orb');
            if (!result.ok) {assert.notEqual(result.code,'invalid-outcome',result.reason); continue;}
            if (c.name !== 'Vaal Siphoner' && !s.item.corruption?.enchantments.length) continue;
          }
          if (c.name.includes('Infuser') && c.category==='Quality') {
            const quality = qualityNames.find(n=>!previewWorkshop(engine,s.item,n).reason);
            if (!quality || !['equipment'].includes(getWorkshopTargetKind(s.item))) break;
            s=staged.fork();
            for (let count=0;count<30 && s.apply(quality).ok;count++);
          }
          if (c.name==='Orb of Extraction') {
            if (previewWorkshop(engine,s.item,'artificer').reason) break;
            s=staged.fork();
            assert.ok(s.apply('artificer').ok);
            const aug = Object.values(AUGMENT_RULES).find(r=>{
              const preview=previewSocket(engine,s.item,r.id,0);
              return preview.ok && preview.item.sockets[0] && !preview.item.sockets[0].socketBound;
            });
            if (!aug) break;
            s.socket(aug.id,0);
          }
          const armed = c.category === 'Omens' ? [c.name] : [];
          const choices = c.category==='Forgemarks' ? s.item.modifiers.map(m=>m.id) : [undefined];
          for (const selection of choices) {
            const p = previewWorkshop(engine,s.item,action,armed,selection);
            if (p.reason || !p.costs.includes(c.id)) continue;
            yield {s:s.fork(), key:action, selection, seed, form, target, coverageKey};
            if (seen.has(coverageKey)) break nextKey;
          }
        }
      }
    }
  }
}

function assertEffect(c, before, after, entry) {
  const added = after.modifiers.filter(m=>!before.modifiers.some(x=>identity(x)===identity(m)));
  const removed = before.modifiers.filter(m=>!after.modifiers.some(x=>identity(x)===identity(m)));
  const family = actionKey(entry.id).replace(/^(perfect|greater)-/,'');
  const count = after.modifiers.length;
  if (entry.id===instill) {
    assert.ok(after.instilledNotable);
    assert.deepEqual(after.instilledNotable.emotions,entry.selection);
    return;
  }
  if (entry.id===reveal) assert.equal(after.pending?.options.length,3);
  if (c.category==='Essences' || c.category==='Alloys' || c.category==='Distilled emotions') {
    const row = added.find(m=>m.sourceId===c.id);
    assert.ok(row, c.name + ' missing guaranteed modifier');
    assert.equal(row.id,after.craftedId);
    if (/^(Essence of the Breach|(?:Ancient )?Potent Liquid Contempt)$/.test(c.name))
      assert.equal(after.fracturedId,row.id);
    assert.equal(after.rarity,rare);
    assert.equal(count,before.modifiers.length+Number(before.rarity===magic));
    if (before.rarity===rare) assert.equal(removed.length,1);
  }
  if (c.category==='Forgemarks') assert.equal(after.forgemark?.currencyId,c.id);
  if (c.category==='Abyssal materials') {
    assert.equal(after.pending?.sourceId,c.id);
    assert.ok(['prefix','suffix'].includes(after.pending.lockedSide));
    assert.equal(after.pending.options.length,0);
  }
  if (c.category==='Fluxes') assert.ok(after.modifiers.some(m=>m.sourceId===c.id));
  if (c.category==='Quality'||c.category==='Catalysts') {
    assert.ok(after.quality > (before.quality ?? 0));
    if (c.name.includes('Infuser')) assert.equal(after.infusion?.sourceId,c.id);
    else assert.equal(after.qualityType,c.name);
  }
  if (c.name==='Perfect Flux') assert.equal(after.perfectFlux?.level,20);
  if (c.name.startsWith('Thaumaturgic')) assert.equal(after.skillGemLevel,Number(c.name.match(/\d+/)[0]));
  if (c.name.includes('Jeweller')) assert.equal(after.grantedSkills?.sockets ?? after.supportSockets, Number(c.id.at(-1)));
  if (c.name==='Core Destabiliser') assert.ok(entry.secondaryAugments?.length===1 || entry.secondaryAugments?.length===2 || entry.outcome==='failure');
  if (c.name==='Fracturing Orb') assert.ok(before.modifiers.some(m=>m.id===after.fracturedId));
  if (c.name==="Hinekora's Lock") assert.ok(after.special?.hinekoraLock);
  if (c.name==='Mirror of Kalandra') assert.equal(entry.secondary[0].special?.mirrored,true);
  if (c.name==='Orb of Extraction') assert.ok(after.special?.destroyed && entry.secondaryAugments?.length);
  if (c.name==='Orb of Chance') assert.equal(after.rarity,'unique');
  if (c.name==='Omen of the Ancients') {
    assert.equal(after.rarity,'unique');
    assert.equal(after.special?.ancientsBaseId, before.base.id);
    assert.equal(after.base.itemClass, before.base.itemClass);
    assert.ok(chancePoolForBase(after.base).some(u => u.id === after.special.uniqueId));
  }
  if (c.name==='Vaal Orb') assert.equal(after.special?.corrupted,true);
  if (c.name==="Architect's Orb") assert.ok(after.corruption?.twice || after.special?.destroyed);
  if (c.name.includes('of Sacrifice')) {
    assert.equal(after.corruption?.sacrificeId,c.id);
    assert.equal(count,before.modifiers.length-1);
  }
  if (c.category==='Runeforging') assert.ok(before.base.id!==after.base.id || entry.secondary?.length);
  if (c.category==='Omens') {
    assert.ok(entry.omens.includes(c.name));
    if (c.name==='Omen of Sanctification') assert.ok(after.special.sanctified);
    if (c.name==='Omen of Chance') assert.equal(after.special?.chanceOutcome,'protected-failure');
    if (c.name==='Omen of Light') assert.equal(removed[0]?.origin,'desecrated');
    if (c.name==='Omen of Corruption') assert.notEqual(after.corruption?.outcome,'unchanged');
    if (c.name==='Omen of Abyssal Echoes') assert.ok(after.pending.options.length===3);
    if (c.name.includes('Necromancy')) assert.equal(after.pending?.lockedSide,c.name.includes('Sinistral')?'prefix':'suffix');
    if (c.name==='Omen of Putrefaction') assert.ok(after.pending.remainingSides?.length);
    if (c.name.includes('Chaotic')) assert.equal(count,before.modifiers.length);
  }
  if (family==='artificer') assert.equal(after.sockets.length,before.sockets.length+1);
  if (family==='alchemy') assert.equal(count,4);
  if (family==='transmutation') assert.equal(after.rarity,magic);
  if (family==='regal') assert.equal(after.rarity,rare);
  if (['transmutation','regal','augmentation','exalted'].includes(family))
    assert.equal(added.length,c.name==='Omen of Greater Exaltation'?2:1);
  if (family==='annulment') assert.equal(removed.length,c.name==='Omen of Greater Annulment'?2:1);
  if (family==='chaos' && !c.name.includes('Chaotic')) assert.equal(removed.length,1);
  if (family==='divine') assert.deepEqual(after.modifiers.map(identity),before.modifiers.map(identity));
}

function tryCraft(c, {s,key,selection,seed,form,target}) {
  if (c.category==='Omens') s.toggleOmen(c.id);
  const before = s.item;
  const preview = previewWorkshop(s.engine,before,key,s.activeOmens,selection);
  assert.equal(preview.reason,null);
  assert.ok(preview.costs.includes(c.id));
  const start = snapshot(s);
  const run = s.apply(key,selection);
  assert.ok(run.ok, [c.name,target,orbName(key),run.reason].join(' / '));
  const entry = s.history.at(-1);
  const after = s.item;
  assert.equal(validateItem(s.engine,after),null);
  for (const item of entry.secondary ?? [])
    assert.equal(validateItem(siblingEngine(s.engine,item.base.id),item),null);
  const expected = {...start.spent};
  for (const id of preview.costs) expected[id]=(expected[id]??0)+(preview.amounts?.[id]??1);
  assert.deepEqual(s.spentById,expected);
  if (c.category==='Omens') assert.ok(!s.activeOmens.includes(c.name));
  // A valid but unchanged random draw is not the positive witness.
  if (!entry.secondary?.length && !entry.secondaryAugments?.length &&
      JSON.stringify(reducedItem(before))===JSON.stringify(reducedItem(after))) return;
  if (c.name==='Orb of Chance' && after.rarity!=='unique') return;
  if (c.name==='Omen of Chance' && after.special?.chanceOutcome!=='protected-failure') return;
  if (c.name==="Architect's Orb" && !after.corruption?.twice) return;
  assertEffect(c,before,after,entry);
  const end = snapshot(s);
  assert.ok(s.undo());
  assert.deepEqual(snapshot(s),{...start,redo:true});
  assert.ok(s.redo());
  assert.deepEqual(snapshot(s),end);
  const observation = {target, baseId:before.base.id, level:before.itemLevel, seed, form, action:entry.id,
    ...(before.special?.uniqueId && { uniqueId: before.special.uniqueId }),
    ...(selection && {selection}), costs:entry.costs, ...(entry.amounts && {amounts:entry.amounts}),
    ...(entry.omens.length && {consumed:entry.omens}),
    ...(s.step>1 && {setup:s.history.slice(0,-1).map(step=>step.kind==='currency'?step.id:step.augment.id)})};
  if (after.pending && !after.pending.options.length) assert.ok(s.apply(reveal).ok, c.name+' could not reveal');
  if (s.item.pending?.options.length) {
    assert.equal(s.item.pending.options.length,3);
    if(c.name==='Omen of Abyssal Echoes') assert.ok(s.apply('well:reroll').ok);
    const id=s.item.pending.options[0].id;
    const result = s.apply(choose,id);
    assert.ok(result.ok, c.name+' could not choose: '+result.reason);
    assert.ok(s.item.modifiers.some(m=>m.origin==='desecrated'));
    if(s.item.pending) for (let i=0;i<6 && s.item.pending;i++){
      if(!s.item.pending.options.length) assert.ok(s.apply(reveal).ok);
      assert.ok(s.apply(choose,s.item.pending.options[0].id).ok);
    }
    assert.ok(!s.item.pending);
  }
  if (c.id === vaalCultivationOrb) {
    assert.equal(after.cultivation.removed.id, adorned.original.id);
    assert.ok(adorned.pool.some(row => row.id === after.cultivation.added.id));
    assert.notDeepEqual(after.special.uniqueModifiers, before.special.uniqueModifiers);
    observation.replaced = after.cultivation;
  }
  if (c.name === 'Vaal Siphoner') {
    assert.equal(after.siphon.stage, 'incubating');
    assert.ok(s.apply('siphon:complete').ok);
    assert.equal(s.item.siphon.stage, 'complete');
    assert.equal(s.spentById[c.id], 1);
    const { index, original, effective, before: rolls } = s.item.siphon.result;
    assert.deepEqual(original.values, before.modifiers[index].values);
    if (JSON.stringify(rolls) === JSON.stringify(effective)) return;
    observation.siphoned = { from: original.id, to: effective[index].id, rolls, effective };
  }
  if(after.forgemark) {
    const result=s.apply(reforge);
    assert.ok(result.ok, c.name+' cannot reforge: '+result.reason);
    assert.ok(!s.item.forgemark);
    if (c.name.startsWith('Bloodvial')) assert.ok(s.item.modifiers.some(m=>m.origin==='bloodforged' && m.id===s.item.fracturedId));
  }
  assert.equal(validateItem(s.engine,s.item),null);
  const final = s.item;
  const newRows = final.modifiers.filter(m => !before.modifiers.some(b => identity(b) === identity(m) && b.id === m.id));
  const evidence = { ...observation,
    ...(newRows.length && {added:newRows.map(m=>m.id)}),
    ...(before.modifiers.some(m=>!final.modifiers.some(f=>identity(f)===identity(m))) &&
       {removed:before.modifiers.filter(m=>!final.modifiers.some(f=>identity(f)===identity(m))).map(m=>m.id)}),
    ...(final.base.id!==before.base.id && {output:final.base.id}),
    ...(entry.secondary && {secondary:entry.secondary.map(x=>x.special?.uniqueId ?? x.base.id)}),
    ...(entry.secondaryAugments && {returned:entry.secondaryAugments.map(x=>x.id)}),
    ...(entry.outcome && {outcome:entry.outcome}) };
  return evidence;
}
export function witnesses(c) {
  const rejection=negative(c);
  const byTarget=new Map();
  for (const input of inputs(c,byTarget)) {
    const coverageKey = input.coverageKey ?? input.target;
    if (byTarget.has(coverageKey)) continue;
    let result;
    try { result=tryCraft(c,input); }
    catch (e) { throw Error([c.name,input.target,input.seed,e.message].join(' / '),{cause:e}); }
    if (result) byTarget.set(coverageKey,result);
  }
  if (c.name==='Omen of the Ancients') assert.equal(byTarget.size, ancientsInputs.length, c.name);
  if (c.name.endsWith('Chance')) assert.equal(byTarget.size, chances.length, c.name);
  if (c.name === 'Perfect Flux') assert.equal(byTarget.size, granted.length);
  return {witnesses:[...byTarget.values()],rejection};
}

// Reuse only the actual inputs. The stress runner varies the stream and independently
// checks the committed item, payment, rejection, replay and RNG at the new seeds.
export function stressInput(currency) {
  for (const { s, key, selection } of inputs(currency, new Map())) {
    const omens = currency.category === 'Omens' ? [currency.name] : [];
    const preview = previewWorkshop(s.engine, s.item, key, omens, selection);
    if (!preview.reason && preview.costs.includes(currency.id)) {
      return { engine: s.engine, item: s.item, action: key, omens, selection, currencyId: currency.id,
        ...(currency.name === 'Vaal Siphoner' && { sequence: [{action: key}, {action: 'siphon:complete'}] }) };
    }
  }
  throw Error('Missing paid stress input for ' + currency.id);
}
