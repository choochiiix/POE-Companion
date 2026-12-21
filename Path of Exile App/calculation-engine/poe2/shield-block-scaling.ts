import type { Poe2Modifier } from './model.ts';
import type { Poe2LineContext } from './scoped-stat-lines.ts';

/** Ordinary global block modifiers and the fixed maximum override. */
export function mapBlockChanceSource(text: string, id: string): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key).replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const override = /^Maximum Block chance is (\d+(?:\.\d+)?)%$/i.exec(line);
  if (override && Number(override[1]) <= 90) return [{ id, stat: 'blockChanceMaxOverride', kind: 'BASE', value: Number(override[1]) }];
  const cap = /^([+-]\d+(?:\.\d+)?)% to maximum Block chance$/i.exec(line);
  if (cap) return [{ id, stat: 'blockChanceMax', kind: 'BASE', value: Number(cap[1]) }];
  const flat = /^([+-]\d+(?:\.\d+)?)% (?:Chance to Block Attack Damage|to Block chance)$/i.exec(line);
  if (flat) return [{ id, stat: 'blockChance', kind: 'BASE', value: Number(flat[1]) }];
  const increase = /^(\d+(?:\.\d+)?)% (increased|reduced|more|less) Block chance$/i.exec(line);
  if (!increase) return undefined;
  const direction = increase[2]!.toLowerCase();
  return [{ id, stat: 'blockChance', kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
    value: Number(increase[1]) * (direction === 'reduced' || direction === 'less' ? -1 : 1) }];
}

/** Resolve local shield block before global scaling, as in PoB Item.lua 2781. */
export function resolveLocalShieldBlock(base: number, increased: number): number {
  return Math.floor(base * (1 + increased / 100));
}

/** PoB CalcDefence rounds the global result before applying the maximum. */
export function resolveAttackBlockChance(base: number, modifiers: readonly Poe2Modifier[]): number {
  let flat = 0, increased = 0, more = 1, cap = 50;
  const overrides: number[] = [];
  for (const mod of modifiers) {
    if (mod.stat === 'blockChanceMax') cap += mod.value;
    if (mod.stat === 'blockChanceMaxOverride') overrides.push(mod.value);
    if (mod.stat !== 'blockChance') continue;
    if (mod.kind === 'BASE') flat += mod.value;
    if (mod.kind === 'INC') increased += mod.value;
    if (mod.kind === 'MORE') more *= 1 + mod.value / 100;
  }
  return Math.max(0, Math.min(90, overrides.length ? Math.max(...overrides) : cap,
    Math.floor((base + flat) * (1 + increased / 100) * more + 0.5)));
}

/** Shield skill damage per complete interval of attack block chance. */
export function mapShieldBlockDamage(text: string, id: string, context?: Poe2LineContext): Poe2Modifier[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key).replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) Damage with Shield Skills per (\d+(?:\.\d+)?)% Chance to Block Attack Damage$/i.exec(line);
  if (!match || Number(match[3]) <= 0 || !context?.skillTypes) return undefined;
  if (!context.skillTypes.some(type => type.toLowerCase() === 'shieldskill')) return [];
  return [{ id, stat: 'damage', kind: 'INC', value: Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1),
    scope: 'global', skillId: context.skillId, perBlockChance: { divisor: Number(match[3]) } }];
}
