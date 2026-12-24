import { isRecord, getEquippedItem } from '../character-model.ts';
import { validateBuild, type Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import { evaluateBuild } from '../evaluation.ts';
import { resolveGroupSupports, type GroupSupportLink } from '../phase33-group-support-resolution.ts';
import { socketRestriction } from '../../../../../calculation-engine/poe2/components/restrictions.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { Profile, Encounter } from './types.ts';

type Result = { blocked: string[]; unknown: string[]; costs: string[]; proposal?: Build };
const unique = (values: string[]) => [...new Set(values)];
const records = (value: unknown) => Array.isArray(value) ? value.filter(isRecord) : [];
const evidence = (value: unknown) => JSON.stringify(value, (_key,row) => isRecord(row) ?
  Object.fromEntries(Object.keys(row).sort().map(key=>[key,row[key]])) : row);

/** Expose the independent flat-cost result only when it resolved the exact
 * selected grant and every enabled support. Phase 4 ranking scopes are unrelated.
 */
function verifiedMana(evaluation: ReturnType<typeof evaluateBuild>, group: SkillGroupSave) {
  const identity = evaluation.result.skillIdentity;
  if (!identity) return undefined;
  const supports = (group.supports ?? []).filter(id => group.supportMetadata?.[id]?.enabled !== false);
  const costInput = evaluation.input.skill?.upfrontManaCost;
  const amount = evaluation.result.skillManaCost.value;
  return costInput && evaluation.result.validity.skillManaCost?.status === 'verified' &&
    identity.skillId === group.skillId && (costInput.supportMultipliers?.length ?? 0) === supports.length &&
    (!group.skillDefinitionId || identity.skillDefinitionId === group.skillDefinitionId) &&
    (!group.statSetId || identity.statSetId === group.statSetId) &&
    (group.skillPart === undefined || identity.skillPart === group.skillPart) &&
    typeof amount === 'number' && Number.isFinite(amount) ? amount : undefined;
}

export function checkProposal(profile: Profile, next: SkillGroupSave, data: Poe2CalculationData, encounter: Encounter): Result {
  const blocked: string[] = [], unknown: string[] = [], costs: string[] = [];
  const finish = (proposal?: Build): Result => ({
    blocked: unique(blocked), unknown: unique(unknown), costs: unique(costs),
    ...(proposal && !blocked.length ? { proposal } : {}),
  });
  const base = profile.draft;
  const set = weaponSetsFor(base).find(candidate => candidate === base.weaponSet) ?? 1;
  if (base.weaponSet !== undefined && base.weaponSet !== set) {
    blocked.push('The saved active weapon set is unavailable to this character.');
    return finish();
  }
  const groups = records(base.poe2Skills);
  const selected = resolveSelectedSkillGroup(base.poe2Skills, set) as SkillGroupSave | undefined;
  if (!selected || selected.skillId !== profile.skill.id || selected.skillId !== profile.group.skillId ||
      selected.groupId !== profile.group.groupId || (profile.group.weaponSet ?? 1) !== set ||
      evidence(selected) !== evidence(profile.group)) {
    blocked.push('The advisor profile no longer matches the exact selected active group.');
    return finish();
  }
  const index = groups.findIndex(group => group === selected);
  if (index < 0) {
    blocked.push('The selected source group cannot be located in the scratch draft.');
    return finish();
  }
  const group: SkillGroupSave = { ...selected, ...next };
  if (group.skillId !== selected.skillId || group.groupId !== selected.groupId ||
      (group.weaponSet ?? 1) !== set || group.selected !== true || group.enabled === false ||
      ['skillDefinitionId','statSetId','skillPart'].some(key => group[key] !== selected[key])) {
    blocked.push('The proposal must retain the selected skill, source part, group ID and active weapon set.');
    return finish();
  }
  if (!Array.isArray(group.supports) || group.supports.some(id=>typeof id!=='string')) {
    blocked.push('The proposed support list is invalid.');
    return finish();
  }
  if (new Set(group.supports).size !== group.supports.length) blocked.push('Duplicate support IDs cannot occupy multiple standard sockets.');
  if (group.supports.length > 5) blocked.push('The proposed group exceeds five standard support sockets.');
  const sockets = group.supports.flatMap(id => {
    const socket = group.supportMetadata?.[id]?.socket;
    return typeof socket === 'number' ? [socket] : [];
  });
  if (sockets.some(socket => !Number.isInteger(socket) || socket < 1 || socket > 5))
    blocked.push('A proposed support socket number is outside the standard socket range.');
  if (new Set(sockets).size !== sockets.length) blocked.push('Two linked supports claim the same explicit socket.');

  const definition = profile.definition;
  const statSet = profile.statSet;
  if (profile.skill.kind !== 'active' || !profile.skill.selectable)
    blocked.push('The selected source is not a selectable active skill.');
  if (!definition || !statSet) unknown.push('Exact active skill grant and stat set remain unresolved.');
  else {
    if (group.level === undefined) unknown.push('The selected skill level is unspecified.');
    else if (!Number.isInteger(group.level) || !statSet.levels.some(row => row.level === group.level))
      blocked.push('Selected skill level is unavailable in the chosen source stat set.');
    const restriction = socketRestriction({ ...definition, statSets: [statSet] });
    if (restriction === 'ineligible' && group.supports.length) blocked.push('The selected skill source has no support sockets.');
    if (restriction === 'unverified') unknown.push('The selected skill source socket restriction is unverified.');
  }
  const skillData = isRecord(data.skills) ? data.skills : undefined;
  const sourceRecords = records(skillData?.gems) as unknown as SkillRecord[];
  const activeSource = sourceRecords.find(row=>row.id===profile.skill.id);
  if (!activeSource) unknown.push('The active skill source is unavailable from the preview catalog.');
  const knownTypes = Array.isArray(skillData?.skillTypes) ? skillData.skillTypes.filter((value): value is string => typeof value === 'string') : [];
  const enabled = group.supports.filter(id => group.supportMetadata?.[id]?.enabled !== false);
  const links: GroupSupportLink[] = [];
  const multipliers = new Map<string, { name: string; amount: number }>();
  for (const id of enabled) {
    const support = sourceRecords.find(row => row.id === id);
    if (!support) { unknown.push('Linked support source is unavailable: ' + id); continue; }
    if (support.kind !== 'support') { blocked.push(support.name + ' is not a support gem.'); continue; }
    const meta = group.supportMetadata?.[id];
    if (meta?.verified === false) { unknown.push(support.name + ' has unresolved imported verification.'); continue; }
    const level = meta?.level;
    const quality = meta?.quality ?? 0;
    const defs = Array.isArray(support.skillDefinitions) ? support.skillDefinitions.filter(row => row.supportRules) : [];
    const source = defs.length === 1 ? defs[0] : undefined;
    const set = source && (meta?.statSetId ? source.statSets.find(row => row.id === meta.statSetId) :
      source.statSets.length === 1 ? source.statSets[0] : undefined);
    if (!source || !set || level === undefined) {
      if (source && meta?.statSetId && !set) blocked.push(support.name + ' source stat set is unavailable.');
      else unknown.push(support.name + ' source level or support part is unresolved.');
      continue;
    }
    if (!Number.isInteger(level) || !set.levels.some(row => row.level === level)) {
      blocked.push(support.name + ' level ' + level + ' is unavailable in its selected source part.');
      continue;
    }
    if (!Number.isInteger(quality) || quality < 0 || quality > support.maxQuality) {
      blocked.push(support.name + ' quality is outside the supported source range.');
      continue;
    }
    links.push({ instanceId: id, gem: support, level, quality });
    const multiplier = source.supportRules?.costMultiplier;
    if (typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0)
      multipliers.set(id, { name: support.name, amount: multiplier });
  }
  for (const link of links) if (Array.isArray((link.gem as SkillRecord).incompatibleSupportIds) &&
    ((link.gem as SkillRecord).incompatibleSupportIds as unknown[]).some(id=>enabled.includes(String(id))))
    blocked.push(link.gem.name + ' has a source-declared incompatibility with another enabled link.');
  let resolved: ReturnType<typeof resolveGroupSupports> | undefined;
  if (activeSource && definition && links.length === enabled.length && !blocked.length) {
    try {
      resolved = resolveGroupSupports(activeSource, definition.id, links, [...knownTypes, 'FixedSpeedProjectile']);
      if (resolved.state === 'ineligible') blocked.push('The selected linked support combination conflicts with the source type rules.');
      if (resolved.state === 'unverified') unknown.push('The selected support interaction cannot be fully verified from the source type rules.');
      if (resolved.supersededInstanceIds.length) blocked.push('Some proposed linked support effects are superseded by another linked source.');
    } catch { unknown.push('Support interaction evidence could not be resolved.'); }
  }
  let proposal: Build;
  try { proposal = validateBuild({ ...base, poe2Skills: groups.map((row, i) => i === index ? group : row) }); }
  catch (error) { blocked.push('Proposed build validation: ' + (error instanceof Error ? error.message : String(error))); return finish(); }

  if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 ||
      !Number.isFinite(encounter.enemy) || encounter.enemy < -100 || encounter.enemy > 100) {
    unknown.push('Encounter inputs are outside the supported preview range.');
    return finish(proposal);
  }
  try {
    const evaluate = (build: Build) => evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
    const evaluated = evaluate(proposal);
    const sourceId = 'skill-group:' + (group.groupId ?? index);
    const requirements = evaluated.result.requirements.filter(row => row.sourceId === sourceId ||
      row.slot === 'support-gem' && row.sourceId.endsWith(':' + (group.groupId ?? index)));
    const expected = [profile.skill.id, ...enabled];
    for (const id of expected) {
      const row = requirements.find(row => row.itemId === id);
      const name = sourceRecords.find(gem => gem.id === id)?.name ?? (id === profile.skill.id ? profile.skill.name : id);
      if (!row) { unknown.push(name + ' requirements are unavailable.'); continue; }
      const detail = [...row.reasons, ...Object.entries(row.deficits).map(([key,value]) => key + ' short by ' + value)].join(' · ');
      if (row.status === 'unmet' || row.status === 'invalid') blocked.push(name + ' requirements: ' + (detail || row.status));
      else if (row.status !== 'met') unknown.push(name + ' requirements: ' + (detail || row.status));
    }
    if (evaluated.legality.skill === 'illegal' && !blocked.length) {
      const restriction = profile.skill.card?.weapons;
      const main = getEquippedItem(proposal, 'main-hand', set);
      const itemData = isRecord(data.items) ? data.items : undefined;
      const source = records(itemData?.bases).find(row => row.id === (main?.baseId ?? main?.itemId ?? main?.id));
      const currentWeapon = typeof source?.itemClass === 'string' ? source.itemClass : main?.itemClass ?? 'Unarmed';
      blocked.push(restriction?.trim() ? 'Selected skill setup is illegal in weapon set ' + set +
        '. Source weapon requirement: ' + restriction + '; equipped: ' + currentWeapon + '.' :
        'Selected skill applicability is illegal for this proposed source setup.');
    } else if (evaluated.legality.skill === 'unknown') unknown.push('Selected skill applicability remains provisional in the independent calculation.');
    // Equipment/passive/offence diagnostics unrelated to this group do not
    // become invented support blockers. The flat mana pass has its own gate.
    if (!blocked.length && resolved?.state === 'eligible') {
      const previous = new Set(selected?.supports ?? []);
      for (const id of resolved.activeInstanceIds) {
        const multiplier = multipliers.get(id);
        if (multiplier && !previous.has(id)) costs.push(multiplier.name + ' source cost multiplier: ' + multiplier.amount + '%.');
      }
      const proposed = verifiedMana(evaluated, group);
      if (proposed !== undefined) {
        let current: number | undefined;
        try { current = verifiedMana(evaluate(base), selected); } catch { /* Current cost remains unavailable. */ }
        costs.push(current === undefined ? 'Verified proposed upfront Mana per activation: ' + proposed + '.' :
          'Verified upfront Mana per activation: ' + current + ' → ' + proposed + ' (' + (proposed >= current ? '+' : '') + (proposed - current) + ').');
      } else costs.push('Verified upfront Mana cost is unavailable for this linked setup.');
    }
  } catch { unknown.push('The independent requirement and cost preview could not resolve these exact inputs.'); }
  return finish(proposal);
}
