import { useMemo } from 'react';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { SkillGem, PoE2SkillGroup, SkillsSnapshot } from '../skills-types';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { Poe2TreeData, TreeSnapshot } from '../tree-types';
import { supportSockets } from '../skills-model';
import { gemCard, gemParts } from '../gem-card';
import { indexTree, reachable, rootsFor, selectedForSet } from '../tree-model';
import { nodeText } from '../TreeNodeDetails';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, type Poe2ItemRecord } from '../character-model';
import { Artwork } from '../Artwork';
import './ledger.css';

type SupportMetadata = NonNullable<PoE2SkillGroup['supportMetadata']>[string];
type SocketChange = { index: number; before: string; after: string; previous?: SupportMetadata; next?: SupportMetadata };
type GroupChange = { name: string; before?: SkillGroupSave; after?: SkillGroupSave; sockets: SocketChange[]; settings: boolean };
type NodeChange = { id: string; name: string; lines: string[]; connected?: boolean; scope?: string; removed: boolean };
type ModText = { key: string; text: string; details?: string };
type GearChange = { label: string; before: string; after: string; removed: ModText[]; added: ModText[] };

function groups(build: Build) {
  return (Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : []) as SkillGroupSave[];
}
function skillName(gem: SkillGem | undefined, id: string | undefined) {
  return gem?.name || id || 'Empty socket';
}
function groupKey(row: SkillGroupSave, index: number) {
  return row.groupId || [row.skillId, row.weaponSet ?? 1, index].join(':');
}
function sockets(group?: SkillGroupSave) {
  const linked = group?.supports ?? [];
  return [...supportSockets(linked, group?.supportMetadata), ...linked.slice(5)];
}

function groupChanges(before: Build, after: Build, gems: Map<string, SkillGem>): GroupChange[] {
  const left = new Map(groups(before).map((row, index) => [groupKey(row, index), row]));
  const right = new Map(groups(after).map((row, index) => [groupKey(row, index), row]));
  return [...new Set([...left.keys(), ...right.keys()])].flatMap(key => {
    const before = left.get(key), after = right.get(key);
    const a = sockets(before), b = sockets(after);
    const changes = Array.from({ length: Math.max(a.length, b.length) }, (_, index) => {
      const previous = a[index] ? before?.supportMetadata?.[a[index]] : undefined;
      const next = b[index] ? after?.supportMetadata?.[b[index]] : undefined;
      return { index, before: a[index] ?? '', after: b[index] ?? '', previous, next };
    }).filter(row => row.before !== row.after ||
      (['level', 'quality', 'enabled', 'verified', 'statSetId'] as const).some(field => row.previous?.[field] !== row.next?.[field]));
    const settings = !before || !after || before.skillId !== after.skillId || before.level !== after.level ||
      before.quality !== after.quality || before.skillDefinitionId !== after.skillDefinitionId ||
      before.statSetId !== after.statSetId || before.skillPart !== after.skillPart || before.enabled !== after.enabled;
    return changes.length || settings ? [{
      name: after?.name || before?.name || skillName(gems.get(after?.skillId ?? before?.skillId ?? ''), after?.skillId ?? before?.skillId),
      before, after, sockets: changes, settings,
    }] : [];
  });
}

function supportSource(gem: SkillGem | undefined, metadata: SupportMetadata | undefined) {
  if (!gem) return undefined;
  const parts = gemParts(gem).filter(part => part.skill.supportRules);
  const selected = metadata?.statSetId ? parts.find(part => part.set.id === metadata.statSetId)
    : parts.find(part => part.skill.primary) ?? parts[0];
  const rule = selected?.skill.supportRules ?? (!metadata?.statSetId ? gem.skillDefinitions.find(row => row.supportRules)?.supportRules : undefined);
  const level = metadata?.level ?? 1, quality = metadata?.quality ?? 0;
  const card = !metadata?.statSetId || selected ? gemCard(gem, level, quality, selected) : undefined;
  return { rule, level, quality, card };
}

function LinkSource({ id, metadata, gems, side }: { id: string; metadata?: SupportMetadata; gems: Map<string, SkillGem>; side: 'Before' | 'After' }) {
  if (!id) return <div className="tl-ledger-source"><small>{side}</small><span>Empty socket</span></div>;
  const gem = gems.get(id), source = supportSource(gem, metadata);
  const multiplier = source?.rule?.costMultiplier;
  const effectCount = (source?.card?.effects.length ?? 0) + (source?.card?.qualityEffects.length ?? 0);
  return <div className="tl-ledger-source">
    <small>{side}</small>
    <div className="tl-ledger-link"><Artwork name={skillName(gem, id)} src={gem?.icon} kind="support"/>
      <div><strong>{skillName(gem, id)}</strong>
        <small>{typeof multiplier === 'number' ? multiplier + '% source cost multiplier' : 'Source cost multiplier unavailable'}
          {metadata?.enabled === false ? ' · Disabled' : ''}</small></div>
    </div>
    {metadata?.verified === false && <small>Imported link verification unresolved.</small>}
    {source && <small title="Unset support level and quality use the gem card's source display defaults.">
      Source display level {source.level}, quality {source.quality}%{metadata?.level === undefined || metadata.quality === undefined ? ' · Unspecified inputs use card defaults' : ''}
    </small>}
    {effectCount > 0 ? <ul>{source?.card?.effects.map(text => <li key={text}>{text}</li>)}
      {source?.card?.qualityEffects.map(text => <li key={'quality-' + text}>{text} (quality text)</li>)}</ul>
      : <small>Direct source effect text unavailable.</small>}
    {source?.rule?.addedTypes?.length ? <small>Source adds types: {source.rule.addedTypes.join(', ')}</small> : null}
    {source?.rule?.supportsGemsOnly && <small>Source restriction: skill gems only.</small>}
  </div>;
}

function sourceCost(id: string, metadata: SupportMetadata | undefined, gems: Map<string, SkillGem>) {
  if (!id) return 'Empty';
  const multiplier = supportSource(gems.get(id), metadata)?.rule?.costMultiplier;
  return typeof multiplier === 'number' ? multiplier + '%' : 'Unknown';
}
function socketLabel(index: number) {
  return index < 5 ? 'Socket ' + (index + 1) : 'Extra imported link ' + (index - 4);
}
function value(value: unknown) { return value === undefined || value === null || value === '' ? 'Unspecified' : String(value); }

function groupSettingRows(change: GroupChange) {
  const fields = [
    ['Skill', 'skillId'], ['Gem level', 'level'], ['Quality %', 'quality'], ['Grant', 'skillDefinitionId'],
    ['Stat set', 'statSetId'], ['Skill part', 'skillPart'], ['Enabled', 'enabled'],
  ] as const;
  return fields.flatMap(([label, key]) => change.before?.[key] !== change.after?.[key] ?
    [{ label, before: value(change.before?.[key]), after: value(change.after?.[key]) }] : []);
}

function treeChanges(before: Build, after: Build, raw: unknown): NodeChange[] {
  const left = (isRecord(before.tree) ? before.tree : {}) as Partial<TreeSnapshot>;
  const right = (isRecord(after.tree) ? after.tree : {}) as Partial<TreeSnapshot>;
  const first = new Set(Array.isArray(left.allocatedNodeIds) ? left.allocatedNodeIds : []);
  const second = new Set(Array.isArray(right.allocatedNodeIds) ? right.allocatedNodeIds : []);
  const added = [...second].filter(id => !first.has(id));
  const removed = [...first].filter(id => !second.has(id));
  if (!added.length && !removed.length) return [];
  const data = raw as Poe2TreeData | undefined;
  if (!data || !isRecord(data.nodes) || !isRecord(data.classNodeOverrides) ||
      !isRecord(data.classStartNodeIds) || !isRecord(data.ascendancyStartNodeIds) || !Array.isArray(data.classes)) {
    return [...added.map(id => ({ id, name: id, lines: [], removed: false })),
      ...removed.map(id => ({ id, name: id, lines: [], removed: true }))];
  }
  function context(build: Build, snapshot: Partial<TreeSnapshot>, allocated: Set<string>) {
    const className = String(build.className ?? 'Warrior'), ascendancy = String(build.ascendancy ?? '');
    const set: 1 | 2 | 3 = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
    const nodes = indexTree(data!, className, undefined, ascendancy);
    const roots = rootsFor(data!, className, ascendancy);
    const selected = new Set([...allocated].filter(id => selectedForSet(id, allocated, snapshot.nodeWeaponSets ?? {}, set)));
    return { nodes, roots, connected: reachable(nodes, roots, selected), set };
  }
  const old = context(before, left, first), next = context(after, right, second);
  function node(id: string, removed: boolean): NodeChange | undefined {
    const { nodes, roots, connected, set } = removed ? old : next;
    if (roots.includes(id)) return undefined;
    const snapshot = removed ? left : right;
    const row = nodes.get(id);
    const scoped = snapshot.nodeWeaponSets?.[id];
    const variant = snapshot.variantSelections?.[id];
    const option = variant === undefined ? undefined : row?.variantEffects?.find(effect => effect.effectId === variant);
    const attribute = snapshot.attributeSelections?.[id];
    const lines = [...(option?.stats ?? row?.stats ?? []).map(nodeText)];
    if (attribute) lines.push('Selected attribute: ' + attribute);
    if (row?.variantEffects?.length && !option) lines.push('Variant effect selection unspecified.');
    return {
      id, name: row?.name || id, lines, removed,
      connected: !row || !roots.length || scoped?.length && !scoped.includes(set) ? undefined : connected.has(id),
      scope: scoped?.length ? 'Weapon set ' + scoped.join(', ') : 'Shared allocation',
    };
  }
  return [...added.map(id => node(id, false)), ...removed.map(id => node(id, true))].filter((row): row is NodeChange => !!row);
}

function itemName(item: Poe2ItemRecord | null) {
  if (!item) return 'Empty slot';
  const name = item.name || String(item.baseType ?? item.itemId ?? item.id ?? 'Equipped item');
  return item.variant && item.variant !== 'Current' ? name + ' · ' + String(item.variant) : name;
}
function modifierRows(item: Poe2ItemRecord | null): ModText[] {
  if (!item) return [];
  const sections: [string, unknown][] = [
    ['Implicit', item.implicit], ['Explicit', item.explicit],
  ];
  if (!sections.some(([, rows]) => Array.isArray(rows))) sections.push(['Modifier', item.modifiers]);
  return sections.flatMap(([kind, raw]) => (Array.isArray(raw) ? raw : []).flatMap(row => {
    if (typeof row === 'string') return [{ key: kind + row, text: row }];
    if (!isRecord(row) || typeof row.text !== 'string') return [];
    const stats = Array.isArray(row.stats) ? row.stats.filter(isRecord) : [];
    const details = stats.flatMap(stat => typeof stat.id === 'string' && typeof stat.min === 'number' && typeof stat.max === 'number'
      ? [stat.id + ' ' + (stat.min === stat.max ? stat.min : stat.min + '–' + stat.max)] : []).join(' · ');
    return [{ key: [kind, row.id, row.text, details].join('|'), text: kind + ' · ' + row.text, details }];
  }));
}
function subtract(left: ModText[], right: ModText[]) {
  const remaining = new Map<string, number>();
  for (const row of right) remaining.set(row.key, (remaining.get(row.key) ?? 0) + 1);
  return left.filter(row => {
    const count = remaining.get(row.key) ?? 0;
    if (!count) return true;
    remaining.set(row.key, count - 1);
    return false;
  });
}
function gearChanges(before: Build, after: Build): GearChange[] {
  return EQUIPMENT_SLOTS.flatMap(slot => (slot.weapon ? [1, 2, 3] as const : [1] as const).flatMap(set => {
    const old = getEquippedItem(before, slot.key, set), next = getEquippedItem(after, slot.key, set);
    if (JSON.stringify(old) === JSON.stringify(next)) return [];
    const left = modifierRows(old), right = modifierRows(next);
    return [{ label: slot.label + (slot.weapon ? ' · Set ' + set : ''), before: itemName(old), after: itemName(next),
      removed: subtract(left, right), added: subtract(right, left) }];
  }));
}

export function ChangeLedger({ before, after, data }: { before: Build; after: Build; data: Poe2CalculationData }) {
  const gems = useMemo(() => {
    const raw = data.skills as SkillsSnapshot | undefined;
    return new Map((Array.isArray(raw?.gems) ? raw.gems : []).map(gem => [gem.id, gem]));
  }, [data.skills]);
  const skillChanges = useMemo(() => groupChanges(before, after, gems), [before, after, gems]);
  const passives = useMemo(() => treeChanges(before, after, data.tree), [before, after, data.tree]);
  const gear = useMemo(() => gearChanges(before, after), [before, after]);
  const socketsChanged = skillChanges.reduce((count, group) => count + group.sockets.length, 0);
  const gemChanged = skillChanges.filter(group => group.settings).length;
  const addedNodes = passives.filter(row => !row.removed);
  const connectedNodes = addedNodes.filter(row => row.connected).length;
  const removedNodes = passives.filter(row => row.removed).length;
  const empty = !skillChanges.length && !passives.length && !gear.length;

  const counts = [
    socketsChanged ? socketsChanged + (socketsChanged === 1 ? ' socket' : ' sockets') : '',
    gemChanged ? gemChanged + (gemChanged === 1 ? ' gem setup' : ' gem setups') : '',
    addedNodes.length ? '+' + addedNodes.length + ' passives' : '',
    removedNodes ? '−' + removedNodes + ' passives' : '',
    gear.length ? gear.length + (gear.length === 1 ? ' gear slot' : ' gear slots') : '',
  ].filter(Boolean);
  const preview = skillChanges.flatMap(change => change.sockets.map(row =>
    row.before === row.after ? skillName(gems.get(row.after), row.after) + ' settings' :
      (row.before ? skillName(gems.get(row.before), row.before) : 'Empty') + ' → ' +
      (row.after ? skillName(gems.get(row.after), row.after) : 'Empty')))
    .concat(gear.map(row => row.label + ' · ' + row.after), addedNodes.map(row => '+ ' + row.name), passives.filter(row => row.removed).map(row => '− ' + row.name));
  return <section className="tl-change-ledger" aria-label="Trial input change ledger">
    {empty ? <p className="tl-ledger-empty">No recorded input changes.</p> : <details className="tl-ledger-overview">
      <summary><span className="tl-ledger-overview-title">Input changes</span><small>{counts.join(' · ')}</small>
        {preview.length > 0 && <span className="tl-ledger-overview-preview">{preview.slice(0, 2).join(' · ')}{preview.length > 2 && ' · +' + (preview.length - 2) + ' more'}</span>}
      </summary>
      <div className="tl-ledger-content">
      {!!addedNodes.length && <small>{connectedNodes} of {addedNodes.length} added nodes connected to active roots.</small>}
      {skillChanges.map((change, index) => <div className="tl-ledger-group" key={index}>
        <h4>{change.name} <small>Set {change.after?.weaponSet ?? change.before?.weaponSet ?? 1}</small></h4>
        {groupSettingRows(change).map(row => <div className="tl-ledger-shift" key={row.label}>
          <small>{row.label}</small><span>{row.before} → <strong>{row.after}</strong></span>
        </div>)}
        {change.sockets.map(row => <details className="tl-ledger-detail" key={row.index}>
          <summary><small>{socketLabel(row.index)}</small>
            <span>{row.before === row.after ? skillName(gems.get(row.after), row.after) + ' · Settings changed' : skillName(gems.get(row.before), row.before) + ' → ' + skillName(gems.get(row.after), row.after)}</span>
            <small>Source cost {sourceCost(row.before, row.previous, gems)} → {sourceCost(row.after, row.next, gems)}</small></summary>
          <div className="tl-ledger-swap">
            <LinkSource id={row.before} metadata={row.previous} gems={gems} side="Before"/>
            <LinkSource id={row.after} metadata={row.next} gems={gems} side="After"/>
          </div>
        </details>)}

      </div>)}
      {!!passives.length && <details className="tl-ledger-detail">
        <summary><small>Passive allocation</small><span>{addedNodes.length} added · {removedNodes} removed</span></summary>
        <div className="tl-ledger-nodes">
          {passives.map(row => <div key={row.id + String(row.removed)}>
            <strong>{row.removed ? '− ' : '+ '}{row.name}</strong>
            <small>{row.scope}{row.connected === undefined ? ' · Connection unverified' : row.connected ? ' · Connected to active roots' : ' · Disconnected'}</small>
            {row.lines.length ? <ul>{row.lines.map((text, index) => <li key={index}>{text}</li>)}</ul> : <small>Source node text unavailable.</small>}
          </div>)}
        </div>
      </details>}
      {gear.map(row => <details className="tl-ledger-detail" key={row.label}>
        <summary><small>{row.label}</small><span>{row.before} → {row.after}</span></summary>
        <div className="tl-ledger-gear">
          <div><h5>Modifier text removed ({row.removed.length})</h5>
            {row.removed.length ? <ul>{row.removed.map((mod, index) => <li key={index}>{mod.text}{mod.details && <small>{mod.details}</small>}</li>)}</ul> : <small>None recorded.</small>}</div>
          <div><h5>Modifier text added ({row.added.length})</h5>
            {row.added.length ? <ul>{row.added.map((mod, index) => <li key={index}>{mod.text}{mod.details && <small>{mod.details}</small>}</li>)}</ul> : <small>None recorded.</small>}</div>
        </div>
      </details>)}
      </div></details>}
  </section>;
}
