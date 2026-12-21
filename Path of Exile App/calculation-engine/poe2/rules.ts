/**
 * Auditable PoE2 1.0.0 Hotfix 9 mechanics registry.
 *
 * GGG does not publish a machine-readable mechanics specification. Each record
 * therefore separates immutable game data from patch-aligned community rules
 * and explicitly identifies where character state is still required.
 */
export type Poe2RuleStatus = 'pinned-data' | 'patch-aligned-community' | 'conditional' | 'unresolved';

export interface Poe2RuleRecord {
  readonly id: string;
  readonly mechanic: string;
  readonly targetPatch: 'poe2-1.0.0-hotfix9';
  readonly formulaId: string;
  readonly formula: string;
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  readonly order: string;
  readonly limits: string;
  readonly source: readonly { readonly label: string; readonly pathOrUrl: string; readonly revision: string }[];
  readonly status: Poe2RuleStatus;
  readonly limitation: string;
  readonly tests: readonly string[];
}

const characterSource = {
  label: 'RePoE character class records',
  pathOrUrl: 'data-sources/poe2/character/characters.json',
  revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8',
} as const;
const pob2ProgressionSource = {
  label: 'Pinned PoB2 v0.26.0 character calculation source (development reference)',
  pathOrUrl: 'node_modules/pob2.zip#src/Modules/CalcSetup.lua:960-983; src/Modules/CalcPerform.lua:701-718; src/Modules/CalcDefence.lua:87-96; src/Data/Misc.lua:292-295',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5 · archive SHA-256 7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8',
} as const;
const pob2PhysicalReductionSource = {
  label: 'Pinned PoB2 v0.26.0 physical damage reduction calculation',
  pathOrUrl: 'node_modules/pob2.zip#src/Modules/CalcDefence.lua:1875-1888,2519-2567; src/Data/Misc.lua',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5 · archive SHA-256 7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8',
} as const;
const pob2OffenceSource = {
  label: 'Pinned PoB2 v0.26.0 offence and hit calculation source (development reference)',
  pathOrUrl: 'node_modules/pob2.zip#src/Modules/CalcOffence.lua:182-222,2881-2955,4058-4062,4817-4833; src/Modules/CalcDefence.lua:37-69,442-459; src/Modules/CalcSetup.lua:978-983; src/Classes/Item.lua:2682-2683; src/Data/Bases/sword.lua:16-23; src/Data/Misc.lua:292-297,334-338',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5 · archive SHA-256 7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8',
} as const;
const pob2SceptreSource = {
  label: 'Pinned PoB2 v0.26.0 sceptre base records (development data source)',
  pathOrUrl: 'data-sources/poe2/items/raw/pob2/src/Data/Bases/sceptre.lua',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5 · source SHA-256 dd16f8ceed5cc0b7eaa164caeef5c2298dee1d6ddecc4da769c0e16b88ed0340',
} as const;
const pob2GemRequirementSource = {
  label: 'Pinned PoB2 v0.26.0 in-game gem requirement rule (development reference)',
  pathOrUrl: 'node_modules/pob2.zip#src/Modules/CalcTools.lua:152-159; src/Modules/CalcSetup.lua:2262-2264; src/Data/Gems.lua',
  revision: '3d6df1a6600976d50131baa5698e606f31e51db5 · archive SHA-256 7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8',
} as const;
const communityLife = {
  label: 'Mobalytics Life Explained',
  pathOrUrl: 'https://mobalytics.gg/poe-2/guides/life',
  revision: 'Updated 2026-12-09, before Hotfix 9; patch applicability is community-reported',
} as const;
const communityMana = {
  label: 'Mobalytics Mana Explained',
  pathOrUrl: 'https://mobalytics.gg/poe-2/guides/mana',
  revision: 'Updated 2026-12-09, before Hotfix 9; patch applicability is community-reported',
} as const;
const communityAttributes = {
  label: 'Mobalytics Attributes Explained',
  pathOrUrl: 'https://mobalytics.gg/poe-2/guides/attributes',
  revision: 'Updated 2026-12-10, before Hotfix 9; patch applicability is community-reported',
} as const;
const communityAccuracy = {
  label: 'Mobalytics Accuracy Explained',
  pathOrUrl: 'https://mobalytics.gg/poe-2/guides/accuracy',
  revision: 'Updated 2026-12-09, before Hotfix 9; patch applicability is community-reported',
} as const;
const communityArmour = {
  label: 'Mobalytics How Armour Works in PoE 2',
  pathOrUrl: 'https://mobalytics.gg/poe-2/profile/lenek/guides/how-armour-works-in-poe-2-a-simple-defence-guide',
  revision: 'Updated 2026-12-10; labelled Patch 1.0; patch applicability is community-reported',
} as const;
const communityResistance = {
  label: 'Mobalytics How Armour Works in PoE 2 · resistance section',
  pathOrUrl: 'https://mobalytics.gg/poe-2/profile/lenek/guides/how-armour-works-in-poe-2-a-simple-defence-guide',
  revision: 'Updated 2026-12-10; labelled Patch 1.0; patch applicability is community-reported',
} as const;
const officialPlayerEvasion = {
  label: 'GGG PoE2 0.3.1 patch notes · Player Changes',
  pathOrUrl: 'https://www.pathofexile.com/forum/view-thread/3862213',
  revision: '0.3.1 patch notes, lines 158–162; earlier than the 1.0 Hotfix 9 target',
} as const;
const campaignRewardsSource = {
  label: 'PoE2 1.0 permanent quest bonus checklist',
  pathOrUrl: 'https://allthings.how/path-of-exile-2-permanent-quest-bonuses/',
  revision: 'Observed 2026-12-19; secondary source quoting in-game reward text; patch-specific community evidence',
} as const;
const campaignSpiritSource = {
  label: 'PoE2 1.0 permanent reward checklist',
  pathOrUrl: 'https://games.gg/path-of-exile-2/guides/path-of-exile-2-permanent-buffs/',
  revision: 'Updated 2026-12-12; secondary source quoting item and reward text; patch-specific community evidence',
} as const;

export const poe2RuleRegistry = Object.freeze({
  version: 4,
  targetPatch: 'poe2-1.0.0-hotfix9' as const,
  rules: Object.freeze([
    {
      id: 'progression.attributes.class-start', mechanic: 'Class starting attributes',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'class-base-attributes-v1',
      formula: 'Read Strength, Dexterity, and Intelligence from the selected released class record.',
      inputs: ['Released class identity', 'Pinned class record'], outputs: ['Base attributes (rating points)'],
      order: 'Before passive, equipment, and character modifiers.',
      limits: 'Only the ten released classes are accepted; missing class records remain unavailable.',
      source: [characterSource], status: 'pinned-data', limitation: 'RePoE is a community export; the repository filters unreleased raw classes.',
      tests: ['PoE2 adapter: class differences and missing class data'],
    },
    {
      id: 'progression.attributes.effects', mechanic: 'Attribute modifier stacking',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'flat-inc-more-v1',
      formula: '(base + flat) × (1 + summed increased/reduced / 100) × product(1 + more/less / 100).',
      inputs: ['Class or explicit base attribute', 'Eligible source modifiers'], outputs: ['Effective attribute (points)'],
      order: 'Base, flat, summed increased/reduced, then independent more/less factors.',
      limits: 'Unknown conditions and unnormalized attribute lines remain diagnostics.',
      source: [characterSource, communityAttributes], status: 'patch-aligned-community',
      limitation: 'Modifier semantics are implemented only for normalized modifiers and exact parsed wording.',
      tests: ['PoE2 engine: attribute flat/increased/more ordering'],
    },
    {
      id: 'campaign.permanent-rewards', mechanic: 'Explicit permanent campaign and endgame reward contributions',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'explicit-reward-state-v1',
      formula: 'Add only effects whose reward ID is explicitly present; absent IDs remain unknown and contribute only a known subtotal. Attribute rewards resolve before Life, Mana, and Accuracy progression.',
      inputs: ['Per-reward present/absent state', 'Mutually exclusive Act 4 tattoo choices'],
      outputs: ['Supported Life, Mana, attribute, Spirit, and elemental resistance contributions'],
      order: 'Resolve attribute rewards before derived resources; apply flat resource/resistance bonuses before increased resource modifiers and resistance caps.',
      limits: 'Unspecified rewards do not count as present or absent. No Chaos-resistance reward is included in the scoped 1.0 reward list. Atlas Boons are separate optional endgame inputs.',
      source: [campaignRewardsSource, campaignSpiritSource], status: 'conditional',
      limitation: 'GGG does not publish a machine-readable reward export; effects are secondary-source transcriptions and have not been independently captured from an authorized client. Do not treat them as official patch confirmation.',
      tests: ['PoE2 campaign rewards: present, absent, unknown, choice exclusivity, and metric gating'],
    },
    {
      id: 'progression.life', mechanic: 'Maximum Life progression',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'class-life-level-strength-v1',
      formula: 'class base Life + 12 × character level + 2 × effective Strength, then apply supported Life modifiers.',
      inputs: ['Class baseStats.life', 'Level (1–100)', 'Effective Strength'], outputs: ['Maximum Life (points)'],
      order: 'Derive attributes first; add level and Strength components; then apply Life modifiers.',
      limits: 'No quest Life rewards are inferred. Explicit caller pool values override the derived base. Final value rounds to nearest integer.',
      source: [characterSource, pob2ProgressionSource, communityLife], status: 'conditional',
      limitation: 'Matches pinned PoB2 with explicit reward state. This is reference compatibility, not independent game-client confirmation; unknown reward states remain unavailable for authoritative use.',
      tests: ['PoE2 progression: level and Strength boundaries; Life scaling', 'Phase 3.2 controlled PoB2 progression and reward captures'],
    },
    {
      id: 'progression.mana', mechanic: 'Maximum Mana progression',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'class-mana-level-intelligence-v1',
      formula: 'class base Mana + 4 × character level + 2 × effective Intelligence.',
      inputs: ['Class baseStats.mana', 'Level (1–100)', 'Effective Intelligence'], outputs: ['Maximum Mana (points)'],
      order: 'Derive attributes first; add level and Intelligence components; then apply Mana modifiers.',
      limits: 'No quest Mana rewards are inferred. Explicit caller pool values override the derived base. Final value rounds to nearest integer.',
      source: [characterSource, pob2ProgressionSource, communityMana], status: 'conditional',
      limitation: 'Matches pinned PoB2 with explicit reward state. This is reference compatibility, not independent game-client confirmation; unknown reward states remain unavailable for authoritative use.',
      tests: ['PoE2 progression: level and Intelligence boundaries; Mana scaling', 'Phase 3.2 controlled PoB2 progression and reward captures'],
    },
    {
      id: 'resources.spirit-capacity', mechanic: 'Spirit capacity',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'explicit-spirit-base-v1',
      formula: 'Explicit known reward base + intrinsic item Spirit + supported modifier contributions; omitted reward states remain unknown.',
      inputs: ['Explicit Spirit base and provenance', 'Active equipment/modifiers'], outputs: ['Maximum Spirit (points)'],
      order: 'Resolve known capacity sources before reservation.',
      limits: 'Class/level does not imply quest completion; a known reward subtotal is not authoritative while any relevant Spirit reward state is unknown.',
      source: [pob2SceptreSource,
        { label: 'Mobalytics 1.0 Campaign Checklist', pathOrUrl: 'https://mobalytics.gg/poe-2/profile/mordarim/guides/poe-0-5-campaign-checklist-stats-rewards-skillpoints-and-more', revision: 'Updated 2026-12-15; post-Hotfix 9 secondary source' },
        { label: 'RePoE item records', pathOrUrl: 'data-sources/poe2/items/raw/base_items.json', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' },
      ],
      status: 'conditional', limitation: 'Reward data is explicit and source-attributed, but remains patch-aligned secondary evidence. Unsupported equipment and reservation effects still block feasibility.',
      tests: ['PoE2 reservation: known zero, unknown capacity, and item contribution'],
    },
    {
      id: 'modifiers.stacking', mechanic: 'Modifier stacking', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'flat-inc-more-v1',
      formula: '(base + flat) × (1 + sum(increased/reduced) / 100) × product(1 + more/less / 100).',
      inputs: ['Eligible source modifiers after condition/scope filtering'], outputs: ['Derived stat'],
      order: 'Stable source order is retained in breakdowns; same-kind increased modifiers sum.',
      limits: 'Overrides, conversion, penetration, and unsupported conditional stats are not inferred.',
      source: [communityAttributes], status: 'patch-aligned-community',
      limitation: 'Only explicit normalized mechanics participate.', tests: ['PoE2 engine: modifier scope and stacking'],
    },
    {
      id: 'equipment.local-properties', mechanic: 'Item-local properties', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'local-base-flat-inc-more-v1',
      formula: '(catalogue base + local flat roll) × (1 + local increased / 100) × local more factors × applicable quality factor.',
      inputs: ['Exact catalogue base properties', 'Structured or conservative exact local rolls', 'Ordinary item quality'],
      outputs: ['Resolved local defence and weapon profile'],
      order: 'Resolve each item before character aggregation; local scopes never reapply globally.',
      limits: 'Ordinary quality scales physical weapon damage and local defences. Already-rolled properties are not rolled again. Alternate quality and socket effects require separate evidence.',
      source: [{ label: 'Pinned RePoE item bases/modifiers', pathOrUrl: 'data-sources/poe2/items/raw/', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' },
        pob2OffenceSource],
      status: 'conditional', limitation: 'Ambiguous text and absent base properties remain unavailable diagnostics.',
      tests: ['PoE2 equipment: local/global separation and already-rolled imports'],
    },
    {
      id: 'resistance.player', mechanic: 'Player resistances', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'resistance-flat-penalty-cap-v1',
      formula: 'Elemental effective = clamp(base + flat contributions + supplied campaign penalty, minimum, maximum); Chaos receives no elemental campaign penalty.',
      inputs: ['Explicit base resistance', 'Flat percentage-point modifiers', 'Campaign penalty'],
      outputs: ['Uncapped/effective resistance and damage-taken factor'],
      order: 'Sum flat resistance, add supplied penalty, then cap.',
      limits: 'Base maximum 75%; modeled hard maximum 90%; minimum −200%. Quest rewards are not inferred.',
      source: [pob2ProgressionSource, communityResistance], status: 'conditional',
      limitation: 'Controlled captures verify explicit elemental penalty and reward arithmetic against pinned PoB2; Chaos is independent of the elemental campaign penalty. Historical reward states remain unrecoverable unless separately identified.',
      tests: ['PoE2 defence: caps, penalties, negative values, missing bases', 'Phase 3.2 controlled PoB2 resistance and penalty capture'],
    },
    {
      id: 'defence.armour-hit', mechanic: 'Armour against physical hits', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'armour-hit-size-v1',
      formula: 'reduction (%) = clamp(armour reduction + flat physical reduction, 0, 90); taken hit damage = round(raw hit × (1 − reduction fraction)).',
      inputs: ['Resolved armour rating', 'Physical hit size'], outputs: ['Physical hit reduction (%)'],
      order: 'For each hit, calculate the size-dependent Armour fraction, apply supported resistance/taken factors, then round the resulting damage to an integer.',
      limits: 'Physical hits only unless an explicit separately verified modifier is modeled.',
      source: [communityArmour, pob2PhysicalReductionSource], status: 'patch-aligned-community',
      limitation: 'Damage shifting and special Armour application are out of scope.',
      tests: ['PoE2 defence: variable hit size, zero, cap, mixed damage'],
    },
    {
      id: 'defence.accuracy-evasion', mechanic: 'Player attack hit chance against monsters', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'accuracy-evasion-hit-v1',
      formula: 'Displayed Accuracy = round(6 × (character level − 1) + 6 × effective Dexterity + supported flat sources). For attacks, floor displayed Accuracy × the 2–9 m range multiplier for hit evaluation, then Chance to Hit (%) = clamp(round(125 × effectiveAccuracy / (effectiveAccuracy + 0.3 × evasion)), 5, 100).',
      inputs: ['Player level/Dexterity or explicit Accuracy', 'Monster Evasion rating'],
      outputs: ['Outgoing player attack chance to hit'],
      order: 'Resolve and expose the unpenalized player Accuracy first; apply range falloff only to the attack-vs-target hit chance.',
      limits: 'Player base rating uses the 6-per-level progression from levels after level 1 plus 6 × Dexterity; raw Accuracy remains separately visible, and range affects attack hit chance only when a distance is supplied.',
      source: [pob2OffenceSource, communityAttributes], status: 'conditional',
      limitation: 'The level/Dexterity terms, distance falloff, hit formula and attack critical confirmation match controlled pinned PoB2 captures. Target Evasion and distance must be supplied explicitly; this is reference compatibility, not game-client confirmation.',
      tests: ['PoE2 defence: monster hit chance boundaries and distance', 'Phase 3.2 controlled PoB2 Accuracy progression and attribute reward captures'],
    },
    {
      id: 'defence.player-evasion', mechanic: 'Player Evasion and monster hit chance against players',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'player-evasion-hit-v1',
      formula: 'Player base Evasion is 7 with no level scaling. Monster chance to hit a player (%) = clamp(round(100 × (1 − 0.95 × player Evasion / (player Evasion + 4 × monster Accuracy))), 5, 100).',
      inputs: ['Explicit monster Accuracy', 'Player Evasion from the 7-point base plus supported equipment/modifiers'],
      outputs: ['Incoming chance to hit and complementary chance to evade (%)'],
      order: 'Resolve player Evasion, then apply the player/minion-specific attacker formula.',
      limits: 'A zero/zero rating pair has an undefined denominator and remains unavailable; no monster level curve is inferred.',
      source: [pob2OffenceSource, officialPlayerEvasion], status: 'conditional',
      limitation: 'The rounded directional hit formula matches the pinned reference; the official 0.3.1 notes precede the pinned 1.0 Hotfix 9 target.',
      tests: ['PoE2 defence: player base Evasion, level independence, directional formula, zero denominator'],
    },
    {
      id: 'defence.energy-shield', mechanic: 'Maximum Energy Shield', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'item-es-local-global-v1',
      formula: 'sum resolved item-local Energy Shield, then apply supported character-level modifiers.',
      inputs: ['Item catalogue Energy Shield bases', 'Local and global modifiers'], outputs: ['Maximum Energy Shield'],
      order: 'Resolve local item values before global scaling.',
      limits: 'Pool routing, recharge, recovery, and special transformations are not modeled.',
      source: [{ label: 'Pinned RePoE item bases', pathOrUrl: 'data-sources/poe2/items/raw/base_items.json', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' }],
      status: 'conditional', limitation: 'Only canonical base properties and exact normalized modifiers are included.',
      tests: ['PoE2 equipment: local Energy Shield and global scaling'],
    },
    {
      id: 'skills.level-scaling', mechanic: 'Exact gem level data', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'pinned-gem-level-row-v1',
      formula: 'Read the exact selected level/stat-set row; no fallback or interpolation.',
      inputs: ['Stable gem ID', 'Selected level and stat set'], outputs: ['Source-backed damage, time, costs, and reservation inputs'],
      order: 'Resolve exact gem level and part before supports and offence.',
      limits: 'Missing levels, actors, parts, and unnormalized scaling remain unavailable.',
      source: [{ label: 'Pinned RePoE gem/skill records', pathOrUrl: 'renderer/public/poe2/skills/data.json', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' }],
      status: 'pinned-data', limitation: 'Some per-level records are source descriptions rather than a complete damage model.',
      tests: ['PoE2 skills: exact level and missing row behavior'],
    },
    {
      id: 'skills.attribute-requirements', mechanic: 'Gem attribute requirements',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'gem-attribute-requirement-v1',
      formula: 'For an active gem with weight w > 0 and level-row required character level L, req = round((5 + (L − 3) × 1.7) × (w / 100)^0.9) + 4; values below 8 become 0. Supports have no attribute requirements.',
      inputs: ['Exact gem identity and pinned attribute weights', 'Selected level-row required character level', 'Active/support gem kind'],
      outputs: ['Exact Strength, Dexterity, and Intelligence thresholds'],
      order: 'Resolve the exact gem stat set and level; derive each weighted attribute threshold before requirement legality.',
      limits: 'Missing exact level or attribute weights remain unknown. This models the pinned 1.0 target reference rule only.',
      source: [pob2GemRequirementSource], status: 'conditional',
      limitation: 'The in-game formula is directly implemented and source-pinned to the development reference; no upstream code runs in production.',
      tests: ['Renderer adapter: gem requirement thresholds and support requirements'],
    },
    {
      id: 'offence.hit-damage', mechanic: 'Supported attack/spell hit damage', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'five-type-hit-damage-v1',
      formula: 'Resolve integer item-local weapon ranges first; apply skill effectiveness to weapon and added damage, then supported flat additions, summed increased/reduced and independent more/less factors. Round final minimum and maximum hit rolls to the nearest game integer before resistance.',
      inputs: ['Exact gem level/stat-set values', 'Resolved weapon profile for attacks', 'Eligible skill modifiers'],
      outputs: ['Physical, Fire, Cold, Lightning, and Chaos ranges'],
      order: 'Resolve and round local item ranges, apply skill base effectiveness, add applicable global flat damage, apply eligible increased/more modifiers, round final hit endpoints, then apply target resistance.',
      limits: 'Conversion, penetration, ailments, projectile multiplicity, and repeated secondary hits are out of scope.',
      source: [{ label: 'Pinned RePoE skill records', pathOrUrl: 'renderer/public/poe2/skills/data.json', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' }, pob2OffenceSource],
      status: 'conditional', limitation: 'Damage effectiveness and support lines are included only when exact normalized fields exist; conversion and damage-over-time are excluded.',
      tests: ['PoE2 offence: all types, attack/spell, scopes, support eligibility'],
    },
    {
      id: 'offence.speed-crit', mechanic: 'Activation rate and critical expectation', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'activation-critical-v1',
      formula: 'Round item base attack rate × local item speed factor to two decimals, convert to a weapon period, add exact per-level additionalAttackTime in seconds, then apply the exact skill attack-speed modifier and supported global speed factors to rate. A source-mapped level row without the field means zero; a missing row remains unknown. Base critical damage is 2× (default +100% critical damage bonus). Apply supported flat/increased/more modifiers to the critical damage bonus and multiply the already-rounded hit range average by the resulting multiplier; attacks make a second accuracy check on critical rolls, so effective critical chance = modified critical chance × attack hit chance. AverageDamage and DPS then include attack hit chance.',
      inputs: ['Source activation time', 'Resolved weapon attack time', 'Exact per-skill attack speed multiplier', 'Eligible speed/crit modifiers', 'Attack target Evasion and distance'],
      outputs: ['Rate, rounded hit ranges, effective critical chance, expected damage per activation, and single-target hit DPS'],
      order: 'Round the local weapon rate before converting it to period; add exact additional attack time in seconds; then apply skill and global speed factors to rate. Resolve and round local weapon damage before skill effectiveness, apply supported global modifiers, round each final non-critical damage endpoint, apply enemy resistance and the critical multiplier without another endpoint rounding, apply crit probability and the attack critical accuracy check, then apply hit chance and activation rate.',
      limits: 'No action-rate cap, multistrike, triggers, conversion, or unsupported conditional effect is modeled.',
      source: [pob2OffenceSource],
      status: 'conditional', limitation: 'Attack timing parameters come from the exact pinned PoB2 skill grant and level rows. This establishes reference compatibility only; attacks require explicit target Evasion and distance, and skills without a mapped timing row remain provisional.',
      tests: ['PoE2 offence: speed, critical chance/multiplier boundaries'],
    },
    {
      id: 'resources.spirit-reservation', mechanic: 'Persistent Spirit reservation', targetPatch: 'poe2-1.0.0-hotfix9',
      formulaId: 'grouped-spirit-cost-v1',
      formula: 'Sum enabled active-set persistent skill reservation and supported linked flat costs/multipliers.',
      inputs: ['Every enabled persistent group in the active weapon set', 'Exact skill/support levels', 'Known Spirit capacity'],
      outputs: ['Known/total used Spirit, remaining capacity, over-reservation'],
      order: 'Select exact skill and support level rows, resolve supported modifiers, then compare with capacity.',
      limits: 'Unknown linked support behavior or capacity makes total used/remaining unavailable.',
      source: [{ label: 'Pinned RePoE gem/skill records', pathOrUrl: 'renderer/public/poe2/skills/data.json', revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511 · 1.0.0.2.8' }],
      status: 'conditional', limitation: 'Reservation rounding and unsourced support effects remain explicit diagnostics.',
      tests: ['PoE2 reservation: active groups, sets, zero, over-reservation, unknown supports'],
    },
    {
      id: 'validity.phase4-objective-eligibility', mechanic: 'Phase 4 metric evidence and legality gate',
      targetPatch: 'poe2-1.0.0-hotfix9', formulaId: 'runtime-evidence-legality-context-gate-v1',
      formula: 'eligible only when runtime inputs are complete, the registered metric scope has qualifying independent numerical evidence, all applicable legality domains pass, and comparison context matches.',
      inputs: ['Per-metric runtime validity', 'Registered real-input numerical evidence', 'Applicable equipment/passive/skill/reservation legality', 'Matching comparison context'],
      outputs: ['eligible, rejected, or unknown per-metric outcome'],
      order: 'Resolve runtime validity first, then evidence scope and applicable legality, then pairwise comparison context.',
      limits: 'Released classes and integer levels 1–100 use common progression rules. Offence and reservation require resolved source mechanic profiles, matching identities and applicable legality; attack timing remains restricted where exact pinned per-level source rows are missing. Synthetic analytical cases do not independently establish reference agreement.',
      source: [{ label: 'Phase 3.3 metric-scope registry', pathOrUrl: 'calculation-engine/poe2/eligibility.ts', revision: 'Phase 3.3 in progress' }],
      status: 'conditional', limitation: 'Unknown effects, incomplete inputs and illegal applicable build state remain ineligible. RePoE omits some PoB2-only mechanics; exact sceptre Spirit and per-level attack timing are supplemented from pinned PoB2 data while broader catalog completeness remains open.',
      tests: ['PoE2 Phase 3.2: runtime completeness remains separate from bounded evidence, exact context, and legality eligibility', 'PoE2 Phase 3.3: source profiles, scoped effects and independent candidate legality'],
    },
  ] satisfies readonly Poe2RuleRecord[]),
});

export const poe2Rules = Object.freeze({
  id: 'poe2-1.0.0-hotfix9-subset-v2',
  snapshotId: 'poe2-1.0.0-hotfix9',
  reference: 'Path of Building Community PoE2 v0.26.0',
  minimumLevel: 1,
  maximumLevel: 100,
  baseMaximumResistance: 75,
  hardMaximumResistance: 90,
  minimumResistance: -200,
  lifePerLevel: 12,
  lifePerStrength: 2,
  manaPerLevel: 4,
  manaPerIntelligence: 2,
  accuracyPerLevel: 6,
  accuracyPerDexterity: 6,
  playerBaseEvasion: 7,
  physicalArmourFactor: 10,
  physicalReductionCap: 90,
  minimumHitChance: 5,
  maximumHitChance: 100,
  minimumCriticalChance: 0,
  maximumCriticalChance: 100,
  baseCriticalMultiplier: 2,
  maximumPlayerAccuracyPenalty: 90,
  noAccuracyPenaltyDistanceMeters: 2,
  maximumAccuracyPenaltyDistanceMeters: 9,
  finalIntegerRounding: 'nearest',
});

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function deriveBaseLife(baseLife: number, level: number, strength: number): number {
  return baseLife + poe2Rules.lifePerLevel * level + poe2Rules.lifePerStrength * strength;
}

export function deriveBaseMana(baseMana: number, level: number, intelligence: number): number {
  return baseMana + poe2Rules.manaPerLevel * level + poe2Rules.manaPerIntelligence * intelligence;
}

export function deriveBaseAccuracy(level: number, dexterity: number): number {
  return poe2Rules.accuracyPerLevel * Math.max(0, level - 1) +
    poe2Rules.accuracyPerDexterity * dexterity;
}

/** Applies the documented player distance penalty only when the distance is explicit. */
export function accuracyAtDistance(accuracy: number, distanceMeters: number): number {
  if (accuracy < 0 || !Number.isFinite(accuracy) || distanceMeters < 0 || !Number.isFinite(distanceMeters)) {
    throw new RangeError('Accuracy and distance must be finite and non-negative');
  }
  const progress = clamp(
    (distanceMeters - poe2Rules.noAccuracyPenaltyDistanceMeters) /
      (poe2Rules.maximumAccuracyPenaltyDistanceMeters - poe2Rules.noAccuracyPenaltyDistanceMeters),
    0,
    1,
  );
  const multiplier = 1 - poe2Rules.maximumPlayerAccuracyPenalty / 100 * progress;
  return Math.floor(accuracy * multiplier);
}

/** PoE2 armour mitigates physical hit damage based on the size of each hit. */
export function armourReduction(armour: number, physicalHit: number): number {
  if (armour < 0 || physicalHit < 0 || !Number.isFinite(armour) || !Number.isFinite(physicalHit)) {
    throw new RangeError('Armour and hit damage must be finite and non-negative');
  }
  if (armour === 0 || physicalHit === 0) return 0;
  return clamp(
    100 * armour / (armour + poe2Rules.physicalArmourFactor * physicalHit),
    0,
    poe2Rules.physicalReductionCap,
  );
}

/** Player attack hit chance from explicit attacker Accuracy and defender Evasion. */
export function hitChance(evasion: number, accuracy: number): number {
  if (evasion < 0 || accuracy < 0 || !Number.isFinite(evasion) || !Number.isFinite(accuracy)) {
    throw new RangeError('Accuracy and evasion must be finite and non-negative');
  }
  if (accuracy === 0) return poe2Rules.minimumHitChance;
  const rawChance = 125 * accuracy / (accuracy + 0.3 * evasion);
  return clamp(Math.round(rawChance), poe2Rules.minimumHitChance, poe2Rules.maximumHitChance);
}

/** Player/minion-specific chance to be hit from the official 0.3.1 formula. */
export function playerHitChance(playerEvasion: number, attackerAccuracy: number): number | null {
  if (playerEvasion < 0 || attackerAccuracy < 0 ||
      !Number.isFinite(playerEvasion) || !Number.isFinite(attackerAccuracy)) {
    throw new RangeError('Player Evasion and attacker Accuracy must be finite and non-negative');
  }
  const denominator = playerEvasion + 4 * attackerAccuracy;
  if (denominator === 0) return null;
  return clamp(Math.round(100 * (1 - 0.95 * playerEvasion / denominator)),
    poe2Rules.minimumHitChance, poe2Rules.maximumHitChance);
}
