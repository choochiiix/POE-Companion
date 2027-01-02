/** Preserve source-only configurations without overlaying the edited active build. */
export function preserveInactiveSource(doc: Document | undefined, firstFreeItemId: number) {
  const result = { specs: [] as string[], activeSpecChildren: [] as string[], activeSlots: [] as string[], skillSets: [] as string[], itemSets: [] as string[], items: [] as string[], configSets: [] as string[], notes: [] as string[], rootChildren: [] as string[], issues: [] as string[], skillId: '1', itemId: '1', configId: '1' };
  if (!doc) return result;
  const root = doc.documentElement;
  const serializer = new XMLSerializer();
  const serialize = (element: Element) => serializer.serializeToString(element);
  const tree = root.querySelector(':scope > Tree');
  const specs = [...(tree?.querySelectorAll(':scope > Spec') ?? [])];
  const activeSpec = Number(tree?.getAttribute('activeSpec') ?? 1) - 1;
  const equipmentParent = root.querySelector(':scope > Items');
  const sourceItems = new Map<string, Element>();
  const duplicateItemIds = new Set<string>();
  for (const item of equipmentParent?.querySelectorAll(':scope > Item') ?? []) {
    const id = item.getAttribute('id') ?? '';
    if (!id || sourceItems.has(id)) duplicateItemIds.add(id);
    else sourceItems.set(id, item);
  }
  if (duplicateItemIds.size) result.issues.push('Duplicate or missing source item IDs prevent reference remapping.');
  const remapped = new Map<string, string>();
  let next = firstFreeItemId;
  function copyItem(id: string) {
    if (duplicateItemIds.has(id)) return undefined;
    if (remapped.has(id)) return remapped.get(id)!;
    const original = sourceItems.get(id);
    if (!original) return undefined;
    const clone = original.cloneNode(true) as Element;
    const replacement = String(next++);
    clone.setAttribute('id', replacement);
    result.items.push(serialize(clone));
    remapped.set(id, replacement);
    return replacement;
  }
  function cloneWithItemReferences(source: Element) {
    const references = [source, ...source.querySelectorAll('[itemId]')].filter(node => node.hasAttribute('itemId'));
    const ids = references.map(node => node.getAttribute('itemId') ?? '0').filter(id => id !== '0');
    if (ids.some(id => duplicateItemIds.has(id) || !sourceItems.has(id))) return undefined;
    const clone = source.cloneNode(true) as Element;
    const clonedReferences = [clone, ...clone.querySelectorAll('[itemId]')].filter(node => node.hasAttribute('itemId'));
    for (const node of clonedReferences) {
      const id = node.getAttribute('itemId') ?? '0';
      if (id === '0') continue;
      const replacement = copyItem(id);
      if (!replacement) return undefined;
      node.setAttribute('itemId', replacement);
    }
    return clone;
  }
  for (const [index, spec] of specs.entries()) {
    if (index === activeSpec) {
      for (const child of Array.from(spec.children).filter(node => !['WeaponSet1', 'WeaponSet2', 'WeaponSet3', 'Overrides'].includes(node.tagName))) {
        const clone = cloneWithItemReferences(child);
        if (!clone) result.issues.push(`Active tree reference ${child.tagName} has an unsupported item reference and was not exported.`);
        else result.activeSpecChildren.push(serialize(clone));
      }
      continue;
    }
    const clone = cloneWithItemReferences(spec);
    if (!clone) result.issues.push(`Inactive tree spec ${index + 1} has an unsupported item reference and was not exported.`);
    else result.specs.push(serialize(clone));
  }

  function inactiveSets(parentName: string, childName: string, activeAttribute: string) {
    const parent = root.querySelector(`:scope > ${parentName}`);
    const sets = [...(parent?.querySelectorAll(`:scope > ${childName}`) ?? [])];
    const activeId = parent?.getAttribute(activeAttribute) ?? '1';
    return { parent, sets, activeId, inactive: sets.filter(set => set.getAttribute('id') !== activeId) };
  }
  const skills = inactiveSets('Skills', 'SkillSet', 'activeSkillSet');
  const config = inactiveSets('Config', 'ConfigSet', 'activeConfigSet');
  const equipment = inactiveSets('Items', 'ItemSet', 'activeItemSet');
  result.skillId = skills.activeId;
  result.configId = config.activeId;
  result.itemId = equipment.activeId;
  for (const set of skills.inactive) {
    const clone = cloneWithItemReferences(set);
    if (!clone) result.issues.push(`Inactive skill set ${set.getAttribute('id')} has an unsupported item reference and was not exported.`);
    else result.skillSets.push(serialize(clone));
  }
  result.configSets = config.inactive.map(serialize);

  const active = equipment.sets.find(set => set.getAttribute('id') === equipment.activeId) ?? equipment.parent;
  for (const slot of active?.querySelectorAll(':scope > Slot') ?? []) {
    if (!/^(?:Flask [12]|Charm [1-6])$/.test(slot.getAttribute('name') ?? '')) continue;
    const clone = cloneWithItemReferences(slot);
    if (clone) result.activeSlots.push(serialize(clone));
    else result.issues.push('A belt slot had a missing source item and was not exported.');
  }
  const activeRefs = new Set([...(active?.querySelectorAll(':scope > Slot') ?? [])].map(slot => slot.getAttribute('itemId') ?? '0'));
  const allRefs = new Set(equipment.sets.flatMap(set => [...set.querySelectorAll(':scope > Slot')].map(slot => slot.getAttribute('itemId') ?? '0')));
  for (const set of equipment.inactive) {
    const clone = cloneWithItemReferences(set);
    if (!clone) {
      result.issues.push(`Inactive item set ${set.getAttribute('id')} has an unsupported or missing item reference and was not exported.`);
      continue;
    }
    result.itemSets.push(serialize(clone));
  }
  // Only items originally unassigned in all sets are retained as unassigned.
  // An item removed from the active build must not reappear as a loose item.
  for (const id of sourceItems.keys()) if (id && !allRefs.has(id) && !activeRefs.has(id)) copyItem(id);
  for (const note of root.querySelectorAll(':scope > Notes')) result.notes.push(serialize(note));
  for (const child of Array.from(root.children).filter(node => !['Build', 'Tree', 'Skills', 'Items', 'Config', 'Notes'].includes(node.tagName))) {
    const clone = cloneWithItemReferences(child);
    if (!clone) result.issues.push(`Source section ${child.tagName} has an unsupported item reference and was not exported.`);
    else result.rootChildren.push(serialize(clone));
  }
  if (result.specs.length || result.activeSpecChildren.length || result.skillSets.length || result.itemSets.length || result.configSets.length || result.notes.length || result.rootChildren.length || result.items.length)
    result.issues.push('Inactive source configurations and unassigned items were preserved as reference data; review them before activating.');
  return result;
}
