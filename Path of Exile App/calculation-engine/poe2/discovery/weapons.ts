import { weaponName } from './labels.ts';

// The pinned MartialWeapon, ParryingShield and ArmouredShield keyword records
// define these classes. Do not classify generic "Sword" as either handedness.
const melee = new Set([
  'one-hand-sword',
  'one-hand-mace',
  'one-hand-axe',
  'two-hand-sword',
  'two-hand-mace',
  'two-hand-axe',
  'dagger',
  'flail',
  'claw',
  'quarterstaff',
  'spear',
  'talisman',
]);
const martial = new Set([...melee, 'bow', 'crossbow', 'traptool']);
const shield = new Set(['towershield', 'targe', 'crestshield', 'buckler']);
const known = new Set([
  ...martial,
  ...shield,
  'quiver',
  'wand',
  'staff',
  'sceptre',
  'focus',
  'unarmed',
]);
type Fit = 'yes' | 'no' | 'unknown';

export function handClass(raw: string, tags: readonly string[] = []) {
  const plain = raw.trim();
  if (['Sword', 'Mace', 'Axe'].includes(plain)) {
    if (tags.some((t) => /^one(?:hand|[ _-]hand[ _-]weapon)$/i.test(t))) return 'One Hand ' + plain;
    if (tags.some((t) => /^two(?:hand|[ _-]hand[ _-]weapon)$/i.test(t))) return 'Two Hand ' + plain;
  }
  return plain === 'Quarterstaff' ? 'Warstaff' : plain;
}

/** Missing equipment is an open requirement during discovery. An exact loadout
 * must actually contain both weapons to meet a paired restriction. */
export function restrictionFit(
  restrictions: readonly string[],
  main?: string,
  off?: string,
  exact = false,
): Fit {
  if (!restrictions.length) return 'yes';
  const m = main ? weaponName(main) : '',
    o = off ? weaponName(off) : '';
  const check = (value: string, allowed: boolean): Fit =>
    !value ? (exact ? 'no' : 'unknown') : allowed ? 'yes' : known.has(value) ? 'no' : 'unknown';
  const both = (a: Fit, b: Fit): Fit =>
    a === 'no' || b === 'no' ? 'no' : a === 'yes' && b === 'yes' ? 'yes' : 'unknown';
  const checks = restrictions.map((value): Fit => {
    const key = weaponName(value);
    if (key === 'any' || key === 'none') return 'yes';
    if (key === 'dual-sword' || key === 'dual-daggers') {
      const type = key === 'dual-sword' ? 'one-hand-sword' : 'dagger';
      return both(check(m, m === type), check(o, o === type));
    }
    if (key === 'armoured-shield') return check(o, shield.has(o) && o !== 'buckler');
    if (key === 'any-shield') return check(o, shield.has(o));
    if (key === 'dagger-&-parrying-shield')
      return both(check(m, m === 'dagger'), check(o, o === 'buckler' || o === 'targe'));
    if (/^any-(?:non-talisman-)?(?:melee-)?martial-weapon(?:-or-unarmed)?$/.test(key)) {
      if (key.endsWith('-or-unarmed') && m === 'unarmed') return 'yes';
      if (key.includes('non-talisman') && m === 'talisman') return 'no';
      return check(m, (key.includes('melee') ? melee : martial).has(m));
    }
    if (known.has(key)) return check(m, m === key);
    return 'unknown';
  });
  return checks.includes('yes') ? 'yes' : checks.every((x) => x === 'no') ? 'no' : 'unknown';
}
