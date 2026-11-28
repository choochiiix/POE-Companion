// Editorial priorities select a varied shortlist. They are not damage estimates.
// Keys are stable gem IDs from the pinned PoB export.
const options = {
  FirePenetration: { role: 'Damage', priority: 100, hitType: 'fire' },
  ColdPenetration: { role: 'Damage', priority: 100, hitType: 'cold' },
  LightningPenetration: { role: 'Damage', priority: 100, hitType: 'lightning' },
  SpellEcho: { role: 'Damage', priority: 88, actor: 'spell', summaryLine: 1, condition: 'Repeats the spell and commits you to the repeat.' },
  ControlledDestruction: { role: 'Damage', priority: 80, actor: 'spell', summaryLine: 1, condition: 'Costs 80% of your critical strike chance for the supported skill.' },
  ElementalFocus: { role: 'Damage', priority: 78, elemental: true, condition: 'The supported skill cannot inflict elemental ailments. Use another source if your setup needs them.' },
  ConcentratedEffect: { role: 'Damage', priority: 77, condition: 'More area damage with 30% less area of effect.' },
  FasterCasting: { role: 'Damage', priority: 73, actor: 'spell' },
  FasterAttacks: { role: 'Damage', priority: 84, actor: 'attack' },
  ElementalDamageWithAttacks: { role: 'Damage', priority: 93, actor: 'attack', elemental: true },
  MeleePhysicalDamage: { role: 'Damage', priority: 98, sourceType: 'physical', condition: 'Scales the physical portion before conversion. Comes with 10% less attack speed.' },
  Multistrike: { role: 'Damage', priority: 90, actor: 'attack', condition: 'Repeats the attack twice. The repeats deal different damage from the first swing.' },
  Brutality: { role: 'Damage', priority: 89, hitType: 'physical', condition: 'The supported skill cannot deal elemental or chaos damage.' },
  AddedFireDamage: { role: 'Damage', priority: 85, sourceType: 'physical', addedType: 'fire' },
  AddedColdDamage: { role: 'Damage', priority: 66, addedType: 'cold' },
  AddedLightningDamage: { role: 'Damage', priority: 66, addedType: 'lightning' },
  AddedChaosDamage: { role: 'Damage', priority: 65, addedType: 'chaos' },
  GreaterMultipleProjectiles: { role: 'Clear', priority: 92, condition: 'Covers more targets at the cost of projectile damage. Extra projectiles give no assumed same-target multiplier.' },
  Pierce: { role: 'Clear', priority: 93, condition: 'Projectiles can keep travelling through targets. They do not hit the same target again just because they pierce.' },
  Chain: { role: 'Clear', priority: 91, condition: 'Reaches extra targets with less hit damage. Extra chains do not guarantee more hits on a lone boss.' },
  Fork: { role: 'Clear', priority: 72, condition: 'Splits projectiles after a hit for more coverage.' },
  FasterProjectiles: { role: 'Clear', priority: 86 },
  IncreasedAreaofEffect: { role: 'Clear', priority: 74, condition: 'Increases coverage for effects that use the skill’s area.' },
  MeleeSplash: { role: 'Clear', priority: 94, condition: 'Adds splash around targets struck by the melee component.' },
  Archmage: { role: 'Setup', priority: 83, addedType: 'lightning', condition: 'Needs a large unreserved mana pool and enough recovery to cover the higher cost.' },
  Inspiration: { role: 'Setup', priority: 91, condition: 'Spend mana with the supported skill to gain Inspiration charges. The charges reset after enough spending.' },
  ArcaneSurge: { role: 'Setup', priority: 89, condition: 'Spend enough mana with the supported skill to activate Arcane Surge. Higher levels raise that threshold.' },
  Combustion: { role: 'Setup', priority: 96, hitType: 'fire', condition: 'Ignite with the supported skill to reduce the target’s fire resistance.' },
  PhysicalToLightning: { role: 'Setup', priority: 95, sourceType: 'physical', addedType: 'lightning', condition: 'Changes the damage split. Recheck which resistance and ailment effects apply after conversion.' },
  Lifetap: { role: 'Setup', priority: 70, condition: 'Spend life instead of mana. Make sure recovery can cover the life cost.' },
};

const gemPrefix = 'Metadata/Items/Gems/SkillGemSupport';
export function supportOption(id) {
  return String(id).startsWith(gemPrefix) ? options[id.slice(gemPrefix.length)] : undefined;
}
