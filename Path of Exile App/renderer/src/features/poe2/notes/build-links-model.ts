import { usedLinks } from './indexing.ts';
import type { Note, NoteLink } from './types.ts';
import type { Sources } from '../canvas/types.ts';
import type { Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';

export type BuildMention = { link: NoteLink; state: 'present' | 'inactive' | 'missing' | 'unresolved'; detail: string };
type Row = Record<string, unknown>;
const record = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const tracked = new Set(['skill','support','unique','base','passive']);
const slotLabel = (slot: string) => slot.replaceAll('-', ' ');
const stringId = (value: unknown) => typeof value === 'string' && value ? value : undefined;

function equipment(build: Build, activeSet: number) {
  const entries: { item: Row; location: string; active: boolean }[] = [];
  let invalid = false;
  function collect(value: unknown, location: string, active: boolean) {
    if (value === null || value === undefined) return;
    if (!record(value)) invalid = true;
    else entries.push({ item: value, location, active });
  }
  if (build.equipment !== undefined && !record(build.equipment)) invalid = true;
  const shared = record(build.equipment) ? build.equipment : {};
  const sets = record(build.weaponSets) ? build.weaponSets : {};
  if (build.weaponSets !== undefined && !record(build.weaponSets)) invalid = true;
  for (const [slot, item] of Object.entries(shared)) {
    if (slot === 'main-hand' || slot === 'off-hand') collect(item, `Legacy ${slotLabel(slot)}`, !record(sets[String(activeSet)]));
    else collect(item, slotLabel(slot), true);
  }
  for (const [key, value] of Object.entries(sets)) {
    if (!['1','2','3'].includes(key) || !record(value)) { invalid = true; continue; }
    for (const [slot, item] of Object.entries(value)) {
      if (slot === 'main-hand' || slot === 'off-hand') collect(item, `Set ${key} · ${slotLabel(slot)}`, Number(key) === activeSet);
    }
  }
  return { entries, invalid };
}

function itemMention(link: NoteLink, data: Sources, build: Build, activeSet: number): BuildMention {
  const bases = data.catalog?.bases;
  const uniques = data.catalog?.uniques;
  const targetKnown = link.kind === 'unique' ? uniques?.some(row => row.id === link.sourceId) : bases?.some(row => row.id === link.sourceId);
  const { entries, invalid } = equipment(build, activeSet);
  let unresolvedIdentity = invalid;
  const matched = entries.filter(({ item }) => {
    const ids = [stringId(item.itemId), stringId(item.id)].filter((id): id is string => !!id);
    const unique = uniques?.find(row => ids.includes(row.id));
    const baseId = stringId(item.baseId) ?? unique?.baseId ?? ids.find(id => bases?.some(row => row.id === id));
    if (link.kind === 'base') {
      if (baseId === link.sourceId || ids.includes(link.sourceId)) return true;
      if (!baseId || !bases?.some(row => row.id === baseId)) unresolvedIdentity = true;
    } else {
      if (ids.includes(link.sourceId)) return true;
      if (!unique && (item.rarity === 'Unique' || item.rarity === undefined && !ids.some(id => bases?.some(row => row.id === id)))) unresolvedIdentity = true;
    }
    return false;
  });
  if (matched.length) {
    const active = matched.some(row => row.active);
    return { link, state: active ? 'present' : 'inactive', detail: matched.map(row => `${row.location}${row.active ? '' : ' · inactive'}`).join(' · ') + (targetKnown ? '' : ' · Source record unavailable') };
  }
  if (!targetKnown || unresolvedIdentity) return { link, state: 'unresolved', detail: !targetKnown ? 'Source item record unavailable' : 'Some saved equipment identities are unresolved' };
  return { link, state: 'missing', detail: 'Not equipped' };
}

function gemMention(link: NoteLink, data: Sources, build: Build, activeSet: number): BuildMention {
  const target = data.skills?.gems?.find(row => row.id === link.sourceId && row.kind === (link.kind === 'support' ? 'support' : 'active'));
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills : [];
  let unresolved = build.poe2Skills !== undefined && !Array.isArray(build.poe2Skills);
  const matches: { detail: string; active: boolean }[] = [];
  for (const raw of groups) {
    if (!record(raw)) { unresolved = true; continue; }
    const set = raw.weaponSet === 2 || raw.weaponSet === 3 ? raw.weaponSet : 1;
    const groupName = String(raw.name ?? data.skills?.gems?.find(row => row.id === raw.skillId)?.name ?? 'Skill group');
    const disabled = raw.enabled === false;
    const active = !disabled && set === activeSet;
    if (link.kind === 'skill') {
      if (raw.skillId === link.sourceId) matches.push({ active, detail: `Set ${set} · ${groupName}${disabled ? ' · disabled' : set !== activeSet ? ' · other set' : raw.selected === true ? ' · selected' : ''}` });
      else if (!stringId(raw.skillId)) unresolved = true;
    } else if (Array.isArray(raw.supports)) {
      if (raw.supports.some(id => typeof id !== 'string')) unresolved = true;
      if (!raw.supports.includes(link.sourceId)) continue;
      const entry = record(raw.supportMetadata) ? raw.supportMetadata[link.sourceId] : undefined;
      const metadata = record(entry) ? entry : {};
      const linked = active && metadata.enabled !== false;
      matches.push({ active: linked, detail: `Set ${set} · ${groupName}${disabled || metadata.enabled === false ? ' · disabled' : set !== activeSet ? ' · other set' : ' · linked'}${metadata.verified === false ? ' · compatibility unverified' : ''}` });
    } else if (raw.supports !== undefined) unresolved = true;
  }
  if (matches.length) return { link, state: matches.some(row => row.active) ? 'present' : 'inactive', detail: matches.map(row => row.detail).join(' · ') + (target ? '' : ' · Source gem unavailable') };
  if (!target || unresolved) return { link, state: 'unresolved', detail: !target ? 'Source gem record unavailable' : 'Saved skill-group identities are unresolved' };
  return { link, state: 'missing', detail: link.kind === 'support' ? 'Not linked' : 'No saved skill group' };
}

function passiveMention(link: NoteLink, data: Sources, build: Build, activeSet: number): BuildMention {
  const source = data.tree?.nodes;
  const targetKnown = Array.isArray(source) ? source.some(row => row.id === link.sourceId) : record(source) && Object.hasOwn(source, link.sourceId);
  const tree = record(build.tree) ? build.tree : undefined;
  const ids = Array.isArray(tree?.allocatedNodeIds) ? tree.allocatedNodeIds : undefined;
  if (ids?.includes(link.sourceId)) {
    const assignments = record(tree?.nodeWeaponSets) ? tree.nodeWeaponSets[link.sourceId] : undefined;
    if (assignments !== undefined && (!Array.isArray(assignments) || assignments.some(set => ![1,2,3].includes(set)))) return { link, state: 'unresolved', detail: 'Allocated ID found · weapon-set assignment unresolved' };
    const active = !Array.isArray(assignments) || !assignments.length || assignments.includes(activeSet);
    return { link, state: active ? 'present' : 'inactive', detail: (Array.isArray(assignments) && assignments.length ? `Allocated · Set ${assignments.join(', ')}` : 'Allocated · shared') + (targetKnown ? '' : ' · Source node unavailable') };
  }
  if (!targetKnown || build.tree !== undefined && (!ids || ids.some(id => typeof id !== 'string'))) return { link, state: 'unresolved', detail: !targetKnown ? 'Source passive record unavailable' : 'Saved allocation is unresolved' };
  return { link, state: 'missing', detail: 'Not allocated' };
}

/** Check only explicit saved IDs and state, without calculating requirements or effects. */
export function buildMentions(note: Note, data: Sources, build: Build): BuildMention[] {
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 && weaponSetsFor(build).includes(3) ? build.weaponSet : 1;
  const seen = new Set<string>();
  return usedLinks(note).flatMap(link => {
    const key = `${link.kind}:${link.sourceId}`;
    if (!tracked.has(link.kind) || seen.has(key)) return [];
    seen.add(key);
    if (link.kind === 'base' || link.kind === 'unique') return [itemMention(link, data, build, activeSet)];
    if (link.kind === 'skill' || link.kind === 'support') return [gemMention(link, data, build, activeSet)];
    return [passiveMention(link, data, build, activeSet)];
  });
}
