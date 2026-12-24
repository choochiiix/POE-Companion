import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import { mechanics, mechanicCatalogVersion } from '../mechanics-model.ts';
import { resolveSelectedSkillGroup, skillGroupApplies, skillGroupWeaponSet } from '../selected-skill-group.ts';
import type { Build } from '../platform.ts';
import type { CardRef, Diagram, BoardNode, Sources } from './types.ts';

const maxBuildCards = 36;
type Candidate = CardRef & { key: string; parent: string; label: string; priority: number };
const clip = (value: string, length = 180) => value.length > length ? `${value.slice(0, length - 1)}…` : value;
const text = (value: unknown, fallback = '') => typeof value === 'string' && value.trim() ? value : fallback;
const sourceMap = <T extends { id: string }>(values: readonly T[] = []) => new Map(values.filter(row => typeof row?.id === 'string').map(row => [row.id, row]));

/** Connected, bounded reference graph. Internal board IDs identify positions; source IDs always identify actual catalog records. */
export function diagramFromBuild(entry: { id: string; name: string; build: Build }, data: Sources): Diagram {
  const { build } = entry;
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const gems = sourceMap(data.skills?.gems);
  const uniques = sourceMap(data.catalog?.uniques);
  const bases = sourceMap(data.catalog?.bases);
  const rawTree = data.tree?.nodes;
  const passives = Array.isArray(rawTree) ? sourceMap(rawTree) : new Map(Object.entries(rawTree ?? {}).map(([id, node]) => [id, { ...node, id }]));
  const candidates: Candidate[] = [];
  let unavailable = 0;
  const add = (card: Candidate) => { candidates.push({ ...card, title: clip(card.title), ...(card.note ? { note: clip(card.note, 240) } : {}) }); };

  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : [];
  const selected = resolveSelectedSkillGroup(groups, activeSet);
  const firstSelected = selected ?? groups.find(group => group.selected === true && group.enabled !== false && skillGroupWeaponSet(group) === activeSet);
  groups.forEach((group, index) => {
    const skill = gems.get(text(group.skillId));
    const weaponSet = skillGroupWeaponSet(group);
    const disabled = group.enabled === false;
    const active = skillGroupApplies(group, activeSet, data.skills);
    const isPrimary = group === firstSelected;
    if (!skill || skill.kind !== 'active') { unavailable++; return; }
    const key = `skill-${index}`;
    const priority = isPrimary ? 0 : disabled ? 18 : group.selected === true ? 6 : active ? 10 : 15;
    const groupLabel = group.selected === true ? 'selected skill' : 'skill group';
    add({ key, parent: 'build', priority, kind: 'skill', sourceId: skill.id, title: skill.name,
      label: disabled ? 'disabled group' : `Set ${weaponSet} · ${groupLabel}`,
      note: [`Group ${index + 1}`, `Set ${weaponSet}`, `Gem Lv ${String(group.level ?? '?')}`, group.selected === true ? 'Selected' : '', disabled ? 'Disabled' : ''].filter(Boolean).join(' · ') });
    const metadata = isRecord(group.supportMetadata) ? group.supportMetadata : {};
    (Array.isArray(group.supports) ? group.supports : []).forEach((id, position) => {
      const support = gems.get(text(id));
      if (!support || support.kind !== 'support') { unavailable++; return; }
      const info = isRecord(metadata[support.id]) ? metadata[support.id] as Record<string, unknown> : {};
      const off = info.enabled === false;
      const socket = typeof info.socket === 'number' && Number.isInteger(info.socket) && info.socket >= 1 && info.socket <= 5 ? `Socket ${info.socket}` : `Link ${position + 1}`;
      add({ key: `support-${index}-${position}`, parent: key, priority: off ? 20 : priority + 1,
        kind: 'support', sourceId: support.id, title: support.name, label: off ? 'disabled link' : socket.toLowerCase(),
        note: [`Group ${index + 1}`, socket, info.level !== undefined ? `Lv ${String(info.level)}` : '', off ? 'Disabled' : ''].filter(Boolean).join(' · ') });
    });
    (Array.isArray(group.socketedSkillIds) ? group.socketedSkillIds : []).forEach((id, position) => {
      const socketed = gems.get(text(id));
      if (!socketed || socketed.kind !== 'active') { unavailable++; return; }
      add({ key: `socketed-${index}-${position}`, parent: key, priority: priority + 1, kind: 'skill', sourceId: socketed.id, title: socketed.name,
        label: 'socketed skill', note: `Group ${index + 1} · Socketed active ${position + 1}` });
    });
  });

  for (const slot of EQUIPMENT_SLOTS) for (const set of slot.weapon ? [1, 2, 3] as const : [1] as const) {
    const item = getEquippedItem(build, slot.key, set);
    if (!item) continue;
    const itemIds = [item.itemId, item.id].filter((value): value is string => typeof value === 'string');
    const unique = itemIds.flatMap(id => uniques.get(id) ?? []).at(0);
    const base = [item.baseId, ...itemIds].flatMap(id => typeof id === 'string' ? bases.get(id) ?? [] : []).at(0);
    const record = unique ?? base;
    if (!record) { unavailable++; continue; }
    const active = !slot.weapon || set === activeSet;
    const position = `${slot.label}${slot.weapon ? ` · Set ${set}` : ''}`;
    const rareOrUniqueName = text(item.name, record.name);
    add({ key: `gear-${slot.key}-${set}`, parent: 'build', priority: unique ? active ? 3 : 5 : active ? 9 : 14,
      kind: unique ? 'unique' : 'base', sourceId: record.id, title: rareOrUniqueName, label: position,
      note: [position, rareOrUniqueName !== record.name ? record.name : '', text(item.rarity), slot.weapon && !active ? 'Other weapon set' : '', !unique && item.rarity === 'Unique' ? 'Only base reference resolved' : ''].filter(Boolean).join(' · ') });
  }

  const tree = isRecord(build.tree) ? build.tree : {};
  const allocated = Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : [];
  const nodeSets = isRecord(tree.nodeWeaponSets) ? tree.nodeWeaponSets : {};
  let notableCount = 0;
  allocated.forEach((id, index) => {
    if (typeof id !== 'string') return;
    const node = passives.get(id);
    if (!node) { unavailable++; return; }
    const keystone = node.type === 'keystone' || node.isKeystone === true;
    const notable = node.type === 'notable' || node.isNotable === true;
    if (!keystone && !notable) return;
    const sets = Array.isArray(nodeSets[id]) ? nodeSets[id] as unknown[] : [];
    const label = keystone ? 'keystone' : 'notable';
    const setLabel = sets.length ? `Set ${sets.join('/')}` : 'Shared';
    const priority = keystone ? 4 : notableCount++ < 8 ? 8 : 16;
    add({ key: `passive-${index}`, parent: 'build', priority, kind: 'passive', sourceId: node.id,
      title: text(node.name, 'Allocated passive'), label, note: `${setLabel} · ${label}${node.ascendancy ? ` · ${node.ascendancy}` : ''}` });
  });

  const draft = isRecord(build.poe2MechanicDraft) ? build.poe2MechanicDraft : null;
  if (draft) {
    const mechanic = mechanics.find(row => row.id === draft.id);
    if (mechanic) add({ key: 'mechanic-draft', parent: 'build', priority: 2, kind: 'mechanic', sourceId: mechanic.id,
      title: mechanic.name, label: 'mechanic draft', note: draft.catalogVersion === mechanicCatalogVersion ? 'Saved mechanic draft · reference only' : 'Saved draft · catalog version unverified' });
    else unavailable++;
  }

  const ordered = candidates.map((card, index) => ({ card, index })).sort((a, b) => a.card.priority - b.card.priority || a.index - b.index);
  const included = new Set(['build']);
  const root: BoardNode = { id: 'build', kind: 'build', sourceId: entry.id, title: clip(entry.name), x: 0, y: 0 };
  const nodes: BoardNode[] = [root];
  const edges: Diagram['edges'] = [];
  for (const { card } of ordered) {
    if (nodes.length >= maxBuildCards) break;
    if (!included.has(card.parent)) continue;
    included.add(card.key);
    nodes.push({ id: card.key, kind: card.kind, sourceId: card.sourceId, title: card.title, ...(card.note ? { note: card.note } : {}), x: 0, y: 0 });
    edges.push({ from: card.parent, to: card.key, label: card.label });
  }
  const omitted = candidates.length - (nodes.length - 1);
  root.note = clip([text(build.className, 'Unknown class'), text(build.ascendancy), `Lv ${String(build.level ?? '?')}`, `Active set ${activeSet}`, unavailable ? `${unavailable} unresolved references` : '', omitted ? `${omitted} references omitted at card limit` : ''].filter(Boolean).join(' · '), 240);
  return { nodes, edges };
}
