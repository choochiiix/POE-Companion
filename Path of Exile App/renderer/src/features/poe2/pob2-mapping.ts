import type { Build } from './platform.ts';
import type { Poe2CalculationData } from './calculations-adapter.ts';
import { EQUIPMENT_SLOTS, getEquippedItem, normalizeCharacterIdentity, type Poe2CharacterClass } from './character-model.ts';
import { importPob } from './interop/guidance.ts';

type Row = Record<string, unknown>;
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.map(object) : [];
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]!));
const attr = (name: string, value: unknown) => ` ${name}="${escape(value)}"`;
const element = (name: string, attributes: Row, children = '') => `<${name}${Object.entries(attributes).map(([key, value]) => attr(key, value)).join('')}>${children}</${name}>`;
const textLines = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(line => typeof line === 'string' ? [line] : typeof object(line).text === 'string' ? [String(object(line).text)] : []) : [];

export function mapPob2Build(build: Build, data: Poe2CalculationData, context: { weaponSet: 1 | 2; resistancePenalty: number; enemyResistance: number }) {
  const omissions: string[] = [];
  const classes = rows(object(data.characters).classes) as unknown as Poe2CharacterClass[];
  const identity = normalizeCharacterIdentity(build, classes);
  const character = classes.find(row => row.name === identity.className);
  if (!character) throw Error('Character class catalog unavailable.');
  const asc = character.ascendancies.find(row => row.name === identity.ascendancy);
  if (build.ascendancy && !asc) omissions.push('Ascendancy is not available in the loaded catalog.');
  const tree = object(build.tree);
  const treeData = object(data.tree);
  const nodes = object(treeData.nodes);
  const start = object(treeData.classStartNodeIds)[identity.className];
  const allocated = new Set<string>();
  if (typeof start === 'string') allocated.add(start);
  const assigned: Record<1 | 2, string[]> = { 1: [], 2: [] };
  for (const id of Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : []) {
    const node = object(nodes[String(id)]);
    const numeric = String(node.id ?? '');
    if (!/^\d+$/.test(numeric)) { omissions.push(`Passive ${id} is not mapped.`); continue; }
    allocated.add(numeric);
    const sets = object(tree.nodeWeaponSets)[String(id)];
    if (Array.isArray(sets) && sets.length === 1 && (sets[0] === 1 || sets[0] === 2)) assigned[sets[0] as 1 | 2].push(numeric);
    else if (Array.isArray(sets) && sets.some(set => set === 3)) omissions.push(`Passive ${id} has an unsupported weapon set.`);
  }
  for (const key of ['attributeSelections', 'variantSelections', 'masterySelections']) {
    if (Object.keys(object(tree[key])).length) omissions.push(`Passive ${key} require manual review in PoB2.`);
  }
  const spec = element('Spec', { treeVersion: '1_0', classInternalId: character.treeIndex, ascendancyInternalId: asc?.id ?? '', nodes: [...allocated].join(',') },
    [1, 2].map(set => element(`WeaponSet${set}`, { nodes: assigned[set as 1 | 2].join(',') })).join(''));
  const original = object(build.pobSource);
  const originalXml = Array.isArray(original.xml) ? original.xml.join('') : '';
  let sourceDocument: Document | undefined;
  let originalBuild: Build | undefined;
  if (typeof DOMParser !== 'undefined' && originalXml) {
    try {
      originalBuild = importPob(originalXml, data).build;
      sourceDocument = new DOMParser().parseFromString(originalXml, 'application/xml');
    } catch { omissions.push('Original imported XML could not be remapped.'); }
  }
  const originalSkills = sourceDocument?.querySelector('Skills');
  const originalSet = [...(originalSkills?.querySelectorAll(':scope > SkillSet') ?? [])].find(el => el.getAttribute('id') === (originalSkills?.getAttribute('activeSkillSet') ?? '1'));
  const originalGroups = [...((originalSet ?? originalSkills)?.querySelectorAll(':scope > Skill') ?? [])];
  const gemCatalog = new Map(rows(object(data.skills).gems).map(gem => [gem.id, gem]));
  let skillIndex: number | undefined;
  const skills: string[] = [];
  for (const group of rows(build.poe2Skills)) {
    const set = group.weaponSet ?? 1;
    if (set !== 1 && set !== 2) { omissions.push(`Skill ${group.name ?? group.skillId} uses an unsupported weapon set.`); continue; }
    const gem = gemCatalog.get(group.skillId);
    if (!gem) { omissions.push(`Skill ${group.skillId} is not mapped.`); continue; }
    const oldIndex = typeof group.groupId === 'string' ? /^pob-(\d+)-[12]$/.exec(group.groupId) : null;
    const oldGems = oldIndex ? Array.from(originalGroups[Number(oldIndex[1]) - 1]?.querySelectorAll('Gem') ?? []) : [];
    const gemXML = (id: unknown, level: unknown, quality: unknown, part?: unknown) => {
      const old = oldGems.find(g => g.getAttribute('gemId') === id);
      const attrs: Row = { gemId: id, level, quality, enabled: true };
      if (part !== undefined) attrs.skillPart = part;
      if (old?.hasAttribute('variantId')) attrs.variantId = old.getAttribute('variantId');
      return element('Gem', attrs);
    };
    const gems = [gemXML(group.skillId, group.level ?? 1, group.quality ?? 0, group.skillPart ?? 1)];
    for (const support of Array.isArray(group.supports) ? group.supports : []) {
      if (!gemCatalog.has(support)) { omissions.push(`Support ${support} is not mapped.`); continue; }
      const old = oldGems.find(g => g.getAttribute('gemId') === support);
      gems.push(gemXML(support, old?.getAttribute('level') ?? 1, old?.getAttribute('quality') ?? 0));
    }
    if (set === context.weaponSet && group.selected === true) skillIndex = skills.length + 1;
    skills.push(element('Skill', { enabled: true, set1: set === 1, set2: set === 2, mainActiveSkill: 1 }, gems.join('')));
  }
  const items: string[] = [], slots: string[] = [];
  const baseCatalog = new Map(rows(object(data.items).bases).map(base => [base.id, base]));
  for (const slot of EQUIPMENT_SLOTS) for (const set of slot.weapon ? [1, 2] as const : [1] as const) {
    const item = getEquippedItem(build, slot.key, set);
    if (!item) continue;
    const base = baseCatalog.get(item.baseId) ?? {};
    const baseName = item.baseType ?? base.baseType ?? base.name;
    if (typeof baseName !== 'string') { omissions.push(`${slot.label} has an unknown base.`); continue; }
    const rarity = String(item.rarity ?? 'Normal').toUpperCase();
    const name = String(item.name ?? baseName);
    const implicits = textLines(item.implicit), explicits = textLines(item.explicit);
    const mods = [...implicits, ...explicits];
    if (!mods.length && Array.isArray(item.modifiers) && item.modifiers.length) omissions.push(`${slot.label} contains modifiers without text rolls.`);
    if (Array.isArray(item.unresolvedLines)) for (const line of item.unresolvedLines) omissions.push(`${slot.label} unresolved clipboard line: ${String(line)}`);
    if (mods.some(line => /\(\d+[-–]\d+\)/.test(line))) omissions.push(`${slot.label} contains unresolved roll ranges.`);
    const socketLines = rows(item.sockets).flatMap(socket => textLines(socket.effects));
    if (socketLines.length) omissions.push(`${slot.label} socket effects mapped as modifier text; socket semantics require review.`);
    const lines = [`Rarity: ${rarity}`, ...(['RARE', 'UNIQUE'].includes(rarity) ? [name] : []), baseName];
    if (typeof item.quality === 'number') lines.push(`Quality: ${item.quality}`);
    lines.push(`Implicits: ${implicits.length}`, ...implicits, ...explicits, ...socketLines);
    const id = items.length + 1;
    const originalItem = originalBuild && getEquippedItem(originalBuild, slot.key, set);
    const originalElement = typeof item.pobItemId === 'string' && sourceDocument &&
      [...sourceDocument.querySelectorAll('Items > Item')].find(el => el.getAttribute('id') === item.pobItemId);
    if (originalElement && originalItem && JSON.stringify(originalItem) === JSON.stringify(item)) {
      const clone = originalElement.cloneNode(true) as Element;
      clone.setAttribute('id', String(id));
      items.push(new XMLSerializer().serializeToString(clone));
    } else items.push(element('Item', { id }, escape(lines.join('\n'))));
    const nameInPob = slot.key === 'main-hand' ? 'Weapon 1' : slot.key === 'off-hand' ? 'Weapon 2' : slot.label;
    slots.push(element('Slot', { name: nameInPob + (set === 2 ? ' Swap' : ''), itemId: id, active: true }));
  }
  if (originalXml) {
    if (!originalGroups.length) omissions.push('Imported gem metadata could not be read in this environment.');
    if (Array.isArray(original.omissions)) omissions.push(...original.omissions.map(String).filter(message => !originalGroups.length || !message.includes('support levels and quality retained')));
    if (sourceDocument?.querySelector('Config Input')) omissions.push('Imported configuration outside the selected campaign and enemy resistances requires review.');
  }
  if (build.baseStats || build.stats || build.attributes) omissions.push('Custom character stat overrides are not mapped to PoB2.');
  const config = element('ConfigSet', { id: 1 }, [
    ['resistancePenalty', context.resistancePenalty], ...['Fire', 'Cold', 'Lightning', 'Chaos'].map(type => [`enemy${type}Resist`, context.enemyResistance]),
  ].map(([name, number]) => element('Input', { name, number })).join(''));
  const xml = '<?xml version="1.0" encoding="UTF-8"?>' + element('PathOfBuilding2', {},
    element('Build', { className: identity.className, ascendClassName: identity.ascendancy || 'None', targetVersion: '0_1', level: identity.level, characterLevelAutoMode: false, mainSocketGroup: skillIndex ?? 1 }) +
    element('Tree', { activeSpec: 1 }, spec) +
    element('Skills', { activeSkillSet: 1 }, element('SkillSet', { id: 1 }, skills.join(''))) +
    element('Items', { activeItemSet: 1, weaponSet: context.weaponSet }, items.join('') + element('ItemSet', { id: 1, weaponSet: context.weaponSet }, slots.join(''))) +
    element('Config', { activeConfigSet: 1 }, config));
  return { xml, ...(skillIndex ? { skillIndex } : {}), omissions: [...new Set(omissions)] };
}
