import { INSTILL_RECIPES } from './distillation-recipes.generated.ts';
import { affixLimit, mutationBlock,  type Engine, type Item, type ModRecord, type Rng, type RolledModifier } from './engine.ts';

export interface EmotionRecipe { readonly id: string; readonly name: string; readonly emotions: readonly [string, string, string] }
export const emotionInstillRecipes: readonly EmotionRecipe[] = Object.freeze(INSTILL_RECIPES as readonly EmotionRecipe[]);

const currencyRoot = 'Metadata/Items/Currency/';
const emotionNames = [
  'Diluted Liquid Ire','Diluted Liquid Guilt','Diluted Liquid Greed','Liquid Paranoia','Liquid Envy',
  'Liquid Disgust','Liquid Despair','Concentrated Liquid Fear','Concentrated Liquid Suffering','Concentrated Liquid Isolation',
  'Potent Liquid Melancholy','Potent Liquid Ferocity','Potent Liquid Contempt',
];
const ordinaryIds = Array.from({ length: 10 }, (_, i) => `${currencyRoot}DistilledEmotion${i + 1}`);
const ancientIds = Array.from({ length: 10 }, (_, i) => `${currencyRoot}DistilledEmotionTimeLost${i + 1}`);
const potentIds = [1, 2, 3].map(i => `${currencyRoot}EndgameDistilledEmotion${i}`);
const ancientPotentIds = [1, 2, 3].map(i => `${currencyRoot}EndgameDistilledEmotionTimeLost${i}`);
export const emotionCurrencies: readonly { readonly id: string; readonly name: string; readonly target: 'basic-jewel' | 'time-lost-jewel' | 'both' }[] = Object.freeze([
  ...ordinaryIds.map((id, i) => ({ id, name: emotionNames[i]!, target: 'both' as const })),
  ...ancientIds.map((id, i) => ({ id, name: `Ancient ${emotionNames[i]}`, target: 'time-lost-jewel' as const })),
  ...potentIds.map((id, i) => ({ id, name: emotionNames[i + 10]!, target: 'both' as const })),
  ...ancientPotentIds.map((id, i) => ({ id, name: `Ancient ${emotionNames[i + 10]}`, target: 'time-lost-jewel' as const })),
]);

interface Effect { readonly color: 'Ruby' | 'Sapphire' | 'Emerald' | 'Diamond'; readonly affix: 'prefix' | 'suffix'; readonly text: string }
interface EmotionCraft { readonly currency: string; readonly effects: readonly Effect[]; readonly fractured?: boolean }
const C = (i: number, ancient = false, potent = false) => (potent ? (ancient ? ancientPotentIds[i - 10]! : potentIds[i - 10]!) : (ancient ? ancientIds[i]! : ordinaryIds[i]!));
const e = (color: Effect['color'], affix: Effect['affix'], text: string): Effect => ({ color, affix, text });
const jewelCrafts: readonly EmotionCraft[] = [
 { currency:C(0), effects:[e('Ruby','prefix','(12-18)% increased Armour'),e('Sapphire','prefix','(12-18)% increased maximum Energy Shield'),e('Emerald','prefix','(12-18)% increased Evasion Rating')] },
 { currency:C(1), effects:[e('Ruby','prefix','(8-12)% increased Fire Damage'),e('Sapphire','prefix','(8-12)% increased Cold Damage'),e('Emerald','prefix','(8-12)% increased Lightning Damage')] },
 { currency:C(2), effects:[e('Ruby','prefix','(8-12)% increased Global Physical Damage'),e('Sapphire','prefix','(8-12)% increased Chaos Damage'),e('Emerald','prefix','(8-12)% increased Elemental Damage')] },
 { currency:C(3), effects:[e('Ruby','prefix','(8-12)% increased Attack Damage'),e('Sapphire','suffix','(2-4)% increased Cast Speed'),e('Emerald','suffix','(2-4)% increased Attack Speed')] },
 { currency:C(4), effects:[e('Ruby','suffix','(4-6)% of Skill Mana Costs Converted to Life Costs'),e('Sapphire','prefix','(8-12)% increased Spell Damage'),e('Emerald','suffix','(3-5)% increased Cooldown Recovery Rate')] },
 { currency:C(5), effects:[e('Ruby','suffix','(6-9)% increased Life Regeneration rate'),e('Sapphire','suffix','Recover (1-2)% of maximum Mana on Kill'),e('Emerald','suffix','Recover (1-2)% of maximum Life on Kill')] },
 { currency:C(6), effects:[e('Ruby','suffix','Gain 1 Rage on Melee Hit'),e('Sapphire','suffix','(6-9)% increased Skill Effect Duration'),e('Emerald','prefix','(8-12)% increased Magnitude of Ailments you inflict')] },
 { currency:C(7), effects:[e('Ruby','suffix','(12-18)% increased Critical Damage Bonus'),e('Sapphire','suffix','(12-18)% increased Critical Damage Bonus'),e('Emerald','suffix','(12-18)% increased Critical Damage Bonus')] },
 { currency:C(8), effects:[e('Ruby','prefix','+(1-2) to Maximum Rage'),e('Sapphire','prefix','(4-6)% increased Area of Effect'),e('Emerald','suffix','(1-2)% increased Movement Speed')] },
 { currency:C(9), effects:[e('Ruby','suffix','+1% to Maximum Fire Resistance'),e('Sapphire','suffix','+1% to Maximum Cold Resistance'),e('Emerald','suffix','+1% to Maximum Lightning Resistance'),e('Diamond','suffix','+1% to Maximum Chaos Resistance')] },
 { currency:C(10, false, true), effects:[e('Ruby','suffix','Debilitate Enemies on Hit while you have an Emerald and a Sapphire socketed in your tree'),e('Sapphire','suffix','Inflict Elemental Exposure on Hit while you have a Ruby and an Emerald socketed in your tree'),e('Emerald','suffix','Blind Enemies on Hit while you have a Ruby and a Sapphire socketed in your tree')] },
 { currency:C(11, false, true), effects:['Ruby','Sapphire','Emerald','Diamond'].flatMap(color=>[e(color as Effect['color'],'prefix','(40-60)% increased Effect of Suffixes'),e(color as Effect['color'],'suffix','(40-60)% increased Effect of Prefixes')]) },
 { currency:C(12, false, true), effects:['Ruby','Sapphire','Emerald','Diamond'].flatMap(color=>[e(color as Effect['color'],'prefix','+1 Suffix Modifier allowed'),e(color as Effect['color'],'suffix','+1 Prefix Modifier allowed')]), fractured:true },
 ...Array.from({ length: 10 }, (_, i) => {
   const source = [
    [['Ruby','prefix','Small Passive Skills in Radius also grant (2-3)% increased Armour'],['Sapphire','prefix','Small Passive Skills in Radius also grant (2-3)% increased maximum Energy Shield'],['Emerald','prefix','Small Passive Skills in Radius also grant (2-3)% increased Evasion Rating']],
    [['Ruby','prefix','Small Passive Skills in Radius also grant (1-2)% increased Fire Damage'],['Sapphire','prefix','Small Passive Skills in Radius also grant (1-2)% increased Cold Damage'],['Emerald','prefix','Small Passive Skills in Radius also grant (1-2)% increased Lightning Damage']],
    [['Ruby','prefix','Small Passive Skills in Radius also grant (1-2)% increased Global Physical Damage'],['Sapphire','prefix','Small Passive Skills in Radius also grant (1-2)% increased Chaos Damage'],['Emerald','prefix','Small Passive Skills in Radius also grant (1-2)% increased Elemental Damage']],
    [['Ruby','prefix','Small Passive Skills in Radius also grant (1-2)% increased Attack Damage'],['Sapphire','suffix','Notable Passive Skills in Radius also grant (1-2)% increased Cast Speed'],['Emerald','suffix','Notable Passive Skills in Radius also grant (1-2)% increased Attack Speed']],
    [['Ruby','suffix','Notable Passive Skills in Radius also grant (2-3)% of Skill Mana Costs Converted to Life Costs'],['Sapphire','prefix','Small Passive Skills in Radius also grant (1-2)% increased Spell Damage'],['Emerald','suffix','Notable Passive Skills in Radius also grant (1-3)% increased Cooldown Recovery Rate']],
    [['Ruby','suffix','Notable Passive Skills in Radius also grant (3-5)% increased Life Regeneration rate'],['Sapphire','suffix','Notable Passive Skills in Radius also grant Recover 1% of maximum Mana on Kill'],['Emerald','suffix','Notable Passive Skills in Radius also grant Recover 1% of maximum Life on Kill']],
    [['Ruby','suffix','Notable Passive Skills in Radius also grant Gain 1 Rage on Melee Hit'],['Sapphire','suffix','Notable Passive Skills in Radius also grant (3-5)% increased Skill Effect Duration'],['Emerald','prefix','Notable Passive Skills in Radius also grant (4-6)% increased Magnitude of Ailments you inflict']],
    [['Ruby','suffix','Notable Passive Skills in Radius also grant (6-9)% increased Critical Damage Bonus'],['Sapphire','suffix','Notable Passive Skills in Radius also grant (6-9)% increased Critical Damage Bonus'],['Emerald','suffix','Notable Passive Skills in Radius also grant (6-9)% increased Critical Damage Bonus']],
    [['Ruby','prefix','Notable Passive Skills in Radius also grant +1 to Maximum Rage'],['Sapphire','prefix','Notable Passive Skills in Radius also grant (2-3)% increased Area of Effect'],['Emerald','suffix','Notable Passive Skills in Radius also grant 1% increased Movement Speed']],
    [['Ruby','prefix','Increases and Reductions to Cold and Lightning Damage in Radius are transformed to apply to Fire Damage'],['Sapphire','prefix','Increases and Reductions to Fire and Lightning Damage in Radius are transformed to apply to Cold Damage'],['Emerald','prefix','Increases and Reductions to Cold and Fire Damage in Radius are transformed to apply to Lightning Damage']],
   ][i]!;
    return { currency:C(i,true), effects: source.map(([color,affix,text])=>e(color as Effect['color'],affix as Effect['affix'],text!)) };
 }),
 ...[
  ['Ancient Potent Liquid Melancholy', [['Ruby','prefix','Upgrades Radius to Large; 25% reduced Effect of Small Passive Skills in Radius'],['Sapphire','prefix','Upgrades Radius to Large; 25% reduced Effect of Small Passive Skills in Radius'],['Emerald','prefix','Upgrades Radius to Large; 25% reduced Effect of Small Passive Skills in Radius'],['Diamond','prefix','Upgrades Radius to Large; 25% reduced Effect of Small Passive Skills in Radius']]],
  ['Ancient Potent Liquid Ferocity', [['Ruby','suffix','Notable Passive Skills in Radius also grant +(5-7)% to Fire Resistance'],['Sapphire','suffix','Notable Passive Skills in Radius also grant +(5-7)% to Cold Resistance'],['Emerald','suffix','Notable Passive Skills in Radius also grant +(5-7)% to Lightning Resistance'],['Diamond','suffix','Notable Passive Skills in Radius also grant +(4-5)% to Chaos Resistance']]],
  ['Ancient Potent Liquid Contempt', ['Ruby','Sapphire','Emerald','Diamond'].flatMap(color=>[e(color as Effect['color'],'prefix','+1 Suffix Modifier allowed'),e(color as Effect['color'],'suffix','+1 Prefix Modifier allowed')])],
 ].map(([,rawEffects],i)=>({
   currency:ancientPotentIds[i]!,
   effects:(rawEffects as (Effect | readonly [string,string,string])[]).map(row => Array.isArray(row)
     ? e(row[0] as Effect['color'],row[1] as Effect['affix'],row[2]!) : row as Effect),
   fractured:i===2,
 })),
];

function jewelColor(base: Item['base']): Effect['color'] | null {
  const name = base.name;
  return name.includes('Ruby') ? 'Ruby' : name.includes('Sapphire') ? 'Sapphire' : name.includes('Emerald') ? 'Emerald' : name.includes('Diamond') ? 'Diamond' : null;
}
const basicCraftIds = new Set([...ordinaryIds, ...potentIds]);
const ancientCraftIds = new Set([...ancientIds, ...ancientPotentIds]);
const specialModCache = new WeakMap<Engine, Map<string, ModRecord>>();

export function emotionForcedMods(engine: Engine, base: Item['base']): readonly ModRecord[] {
  const color = jewelColor(base);
  if (!color || base.itemClass !== 'Jewel') return [];
  const isAncientBase = base.name.startsWith('Time-Lost ');
  const rules = jewelCrafts.filter(row => isAncientBase ? ancientCraftIds.has(row.currency) : basicCraftIds.has(row.currency));
  const map = specialModCache.get(engine) ?? new Map<string, ModRecord>();
  const mods = rules.flatMap(row => {
    let effects = row.effects.filter(effect => effect.color === color);
    if (color === 'Diamond' && !effects.length) effects = row.effects.filter(effect => effect.color !== 'Diamond');
    return effects.map((effect,index) => {
    const id = `DistilledEmotion:${row.currency}:${base.id}:${index}`;
    // RePoE's pinned modifier table has no Liquid Emotion special records. Keep
    // sourced literal text, but never invent a calculation stat or numeric roll.
    const mod: ModRecord = Object.freeze({ id, name: null, text: effect.text, domain:'emotion', affixType:effect.affix,
      groups:[id], tags:[], requiredLevel:1, spawnWeights:[], levelRange:{min:1,max:1}, tier:'text-only',
      stats:[], sourceRecord:{type:'distilled-emotion',generationType:'crafted',currencyId:row.currency,baseId:base.id,fractured:!!row.fractured,
        identityKind:'stable-local-literal', literalOutcomeIdentity:`${row.currency}|${base.id}|${effect.color}|${effect.affix}|${index}`,
        calculationStatus:'text-only-unresolved', evidence:'community 1.0 effect reference; absent from pinned RePoE mods.json'} });
    map.set(id,mod); return mod;
    });
  });
  specialModCache.set(engine,map);
  return Object.freeze(mods);
}

/** Community effect strings can supply an integer range without a game stat identity. */
export function emotionRange(mod: ModRecord) {
  if (mod.domain !== 'emotion') return undefined;
  const match = /\((\d+)-(\d+)\)/.exec(mod.text ?? '');
  return match ? { min: Number(match[1]), max: Number(match[2]) } : undefined;
}
export function sampleEmotionValue(mod: ModRecord, rng: Rng) {
  const range = emotionRange(mod);
  return range ? { literalValue: range.min + Math.floor(rng.next() * (range.max - range.min + 1)) } : {};
}

export function emotionAllowance(item: Item, side: 'prefix' | 'suffix'): number {
  if (item.base.itemClass !== 'Jewel' || item.rarity !== 'rare' || !item.fracturedId) return 0;
  const currency = item.base.name.startsWith('Time-Lost ') ? ancientPotentIds[2] : potentIds[2];
  // Each colour lists the prefix granting a suffix first, then its inverse.
  const id = 'DistilledEmotion:' + currency + ':' + item.base.id + ':' + (side === 'suffix' ? 0 : 1);
  return Number(item.fracturedId === id && item.modifiers.some(m =>
    m.id === id && m.origin === 'emotion' && m.sourceId === currency));
}

export function validateEmotionRoll(engine: Engine, item: Item, row: RolledModifier): string | null {
  if (row.origin !== 'emotion' || !row.sourceId) return 'Modifier is not a recorded Liquid Emotion craft.';
  const mod = emotionForcedMods(engine,item.base).find(candidate=>candidate.id===row.id);
  if (!mod || mod.sourceRecord.currencyId !== row.sourceId) return 'Emotion modifier does not match this currency and jewel base.';
  if (mod.sourceRecord.calculationStatus !== 'text-only-unresolved' || mod.stats.length || Object.keys(row.values).length)
    return 'Emotion modifier has unsupported calculation data; expected a text-only outcome with no rolled stats.';
  const range = emotionRange(mod);
  if (range ? row.literalValue === undefined || !Number.isSafeInteger(row.literalValue) ||
      row.literalValue < range.min || row.literalValue > range.max : row.literalValue !== undefined)
    return 'The recorded Emotion value does not match the literal source range.';
  if (mod.sourceRecord.fractured && item.fracturedId !== row.id)
    return 'The Potent Liquid Contempt outcome must be fractured.';
  if (!item.modifiers.some(rolled=>rolled.id===row.id&&rolled.sourceId===row.sourceId)) return 'Emotion modifier is not present on this item.';
  if (item.craftedId !== row.id || item.rarity !== 'rare') return 'Emotion modifier is missing its crafted origin or Rare item state.';
  return null;
}

export function canCraftEmotionJewel(engine: Engine, item: Item, currencyId: string): string | null {
  const definition = emotionCurrencies.find(row=>row.id===currencyId);
  if (!definition) return 'Unsupported Liquid Emotion currency.';
  if (mutationBlock(item)) return mutationBlock(item);
  if (engine.base.id !== item.base.id) return 'This item does not match the selected PoE2 engine base.';
  if (item.rarity !== 'rare') return 'Liquid Emotions require a Rare jewel.';
  if (item.base.itemClass !== 'Jewel' || !jewelColor(item.base)) return 'Liquid Emotions target Basic or Time-Lost jewels.';
  const ancient = item.base.name.startsWith('Time-Lost ');
  if ((definition.target === 'time-lost-jewel') !== ancient) return 'This emotion targets the other jewel family.';
  if (item.craftedId || item.modifiers.some(row=>row.origin==='emotion')) return 'The item already has a crafted modifier.';
  const removable=item.modifiers.filter(row=>row.id!==item.fracturedId);
  if (!removable.length) return 'There is no removable modifier.';
  const forced=emotionForcedMods(engine,item.base).filter(mod=>mod.sourceRecord.currencyId===currencyId);
  if (!forced.length) return 'No guaranteed modifier is recorded for this jewel color.';
  if (item.fracturedId && forced.some(m => m.sourceRecord.fractured))
    return 'This jewel already has a fractured modifier.';
  // The game export does not document removal-side selection. Reject any craft
  // where a possible random removal/outcome pair could exceed an affix cap.
  const legalPairs=emotionPairs(engine,item,forced);
  if (legalPairs.length !== removable.length * forced.length)
    return 'Random removal and the guaranteed affix can exceed the item affix limit; this case is blocked because side-aware removal is not verified.';
  return null;
}

function emotionPairs(engine: Engine,item: Item,forced: readonly ModRecord[]) {
  const removable=item.modifiers.filter(row=>row.id!==item.fracturedId);
  return removable.flatMap(removed=>forced.flatMap(mod=>{
    const prefixCount=item.modifiers.filter(row=>row!==removed&&engine.byId.get(row.id)?.affixType==='prefix').length;
    const suffixCount=item.modifiers.filter(row=>row!==removed&&engine.byId.get(row.id)?.affixType==='suffix').length;
    return (mod.affixType==='prefix'&&prefixCount<affixLimit(item,'prefix') || mod.affixType==='suffix'&&suffixCount<affixLimit(item,'suffix')) ? [{removed,mod}] : [];
  }));
}

export function emotionPoolPaths(engine: Engine, item: Item, currencyId: string) {
  const forced = emotionForcedMods(engine, item.base).filter(mod => mod.sourceRecord.currencyId === currencyId);
  const pairs = emotionPairs(engine, item, forced);
  return [...new Set(pairs.map(pair => pair.removed))].map(removed => ({
    removed, mods: pairs.filter(pair => pair.removed === removed).map(pair => pair.mod),
  }));
}

export function applyEmotionJewel(engine: Engine,item: Item,currencyId: string,rng: Rng): {readonly ok:true;readonly item:Item;readonly samplingModel:'uniform-legal-removal-and-forced-outcome-pair; game odds unknown'}|{readonly ok:false;readonly reason:string} {
  const reason=canCraftEmotionJewel(engine,item,currencyId); if(reason)return {ok:false,reason};
  const forced=emotionForcedMods(engine,item.base).filter(mod=>mod.sourceRecord.currencyId===currencyId);
  const pairs=emotionPairs(engine,item,forced);
  const {removed,mod}=pairs[Math.floor(rng.next()*pairs.length)]!;
  const remaining=item.modifiers.filter(row=>row!==removed);
  const result:Item={...item,modifiers:Object.freeze([...remaining,Object.freeze({id:mod.id,values:Object.freeze({}),...sampleEmotionValue(mod,rng),origin:'emotion',sourceId:currencyId})]),craftedId:mod.id,
    ...(mod.sourceRecord.fractured?{fracturedId:mod.id}:{})};
  return {ok:true,item:Object.freeze(result),samplingModel:'uniform-legal-removal-and-forced-outcome-pair; game odds unknown'};
}

const byEmotions = new Map(emotionInstillRecipes.map(recipe => [recipe.emotions.join('|'), recipe]));
const tokens = new Map(emotionCurrencies.filter(row => row.target === 'both')
  .map(row => [row.id, row.name.replaceAll(' ', '')]));

export function findInstillRecipe(emotions: readonly [string,string,string]): EmotionRecipe | undefined {
  if (!Array.isArray(emotions) || emotions.length !== 3 ||
      emotions.some(id => typeof id !== 'string' || id.includes('|'))) return undefined;
  return byEmotions.get(emotions.map(id => tokens.get(id) ?? id).join('|'));
}
export function canInstill(item: Item, emotions: readonly [string,string,string]): string | null {
  if (mutationBlock(item)) return mutationBlock(item);
  if (item.base.itemClass !== 'Amulet') return 'Instilling targets amulets.';
  if (emotions.some(id=>!ordinaryIds.includes(id)&&!potentIds.includes(id))) return 'Ancient emotions cannot instil amulets.';
  const recipe = findInstillRecipe(emotions);
  if (!recipe) return 'This ordered emotion combination has no pinned passive-tree recipe.';
  if (item.instilledNotable?.id === recipe.id) return 'This notable is already instilled.';
  return null;
}
export function applyInstill(item: Item, emotions: readonly [string,string,string]): {readonly ok:true;readonly item:Item;readonly consumed:readonly [string,string,string]}|{readonly ok:false;readonly reason:string} {
  const reason=canInstill(item,emotions); if(reason)return {ok:false,reason};
  const recipe=findInstillRecipe(emotions)!;
  const storedEmotions=Object.freeze([...emotions]) as unknown as readonly [string,string,string];
  const next:Item={...item,instilledNotable:{id:recipe.id,name:recipe.name,emotions:storedEmotions}};
  return {ok:true,item:Object.freeze(next),consumed:emotions};
}
export function validateInstill(item: Item): string | null {
  const installed=item.instilledNotable; if(!installed)return null;
  if (item.base.itemClass !== 'Amulet' || !Array.isArray(installed.emotions) ||
      installed.emotions.length !== 3 || !installed.emotions.every(id => tokens.has(id)))
    return 'Instilled notable requires an amulet and three exact currency identities.';
  const recipe=findInstillRecipe(installed.emotions);
  return recipe&&recipe.id===installed.id&&recipe.name===installed.name?null:'Installed notable does not match a pinned emotion recipe.';
}
