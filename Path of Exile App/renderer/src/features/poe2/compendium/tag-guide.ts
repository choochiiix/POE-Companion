import type { Poe2ReferenceData, TheoryTerm } from '../theory-data.ts';

type TagGuide = {
  name?: string;
  definition: string;
  relatedIds: string[];
  aliases?: string[];
  internal?: boolean;
  sourceUrl?: string;
};

type ItemUse = { bases: string[]; uniques: string[]; coTags: Map<string, number> };

function displayName(term: TheoryTerm) {
  const raw = term.aliases?.find(alias => alias.trim()) || term.id.replace(/^tag:/, '') || term.name;
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^(str|dex|int)jewel$/i, '$1 jewel')
    .replace(/\b(onehand|twohand)\b/gi, '$1-hand')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map(word => {
      const lower = word.toLowerCase();
      if (lower === '2h' || lower === '1h') return lower.toUpperCase();
      if (lower === 'onhit') return 'on-hit';
      if (lower === 'ilvl') return 'item level';
      if (lower === 'str') return 'Strength';
      if (lower === 'dex') return 'Dexterity';
      if (lower === 'int') return 'Intelligence';
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    });
  return words.join(' ') || term.name;
}

function collectItemUses(data: Poe2ReferenceData) {
  const uses = new Map<string, ItemUse>();
  const catalogTags = new Set((data.theory?.terms || [])
    .filter(term => term.category === 'Item tag')
    .map(term => term.id.slice('tag:'.length)));

  for (const [kind, records] of [
    ['base', data.catalog?.bases || []],
    ['unique', data.catalog?.uniques || []],
  ] as const) {
    for (const item of records) {
      const tags = [...new Set((item.tags || []).filter(tag => catalogTags.has(tag)))];
      for (const tag of tags) {
        let use = uses.get(tag);
        if (!use) {
          use = { bases: [], uniques: [], coTags: new Map() };
          uses.set(tag, use);
        }
        const label = item.name || item.baseType || item.id;
        if (kind === 'base') use.bases.push(label);
        else use.uniques.push(label);
        for (const otherTag of tags) {
          if (otherTag !== tag) use.coTags.set(otherTag, (use.coTags.get(otherTag) || 0) + 1);
        }
      }
    }
  }
  return uses;
}

function itemUseText(use: ItemUse) {
  const parts: string[] = [];
  if (use.bases.length) parts.push(`${use.bases.length} base${use.bases.length === 1 ? '' : 's'}`);
  if (use.uniques.length) parts.push(`${use.uniques.length} unique${use.uniques.length === 1 ? '' : 's'}`);
  return parts.join(' and ');
}

/** Builds source-bounded explanations for the pinned item's tag records. */
export function createTagGuide(data: Poe2ReferenceData): (term: TheoryTerm) => TagGuide {
  const uses = collectItemUses(data);
  const terms = new Map((data.theory?.terms || []).map(term => [term.id, term]));

  return term => {
    const raw = term.id.startsWith('tag:') ? term.id.slice('tag:'.length) : term.aliases?.[0] || term.id;
    const sourceTerm = terms.get(term.id) || term;
    const use = uses.get(raw);
    const count = use ? itemUseText(use) : '';
    const examples = use ? [...use.bases, ...use.uniques].filter(label => !/^(?:UNUSED|DNT|\[DNT\b)/i.test(label)).slice(0, 3) : [];
    const crafting = sourceTerm.usedInCrafting;
    const internal = crafting !== true && !use;
    const statements: string[] = [];

    if (crafting === true) {
      statements.push('This item tag is used in crafting.');
    } else if (crafting === false) {
      statements.push('This item tag is marked as not used in crafting.');
    } else {
      statements.push('The source does not say whether this tag is used in crafting.');
    }

    if (use && count) {
      statements.push(`It appears on ${count} in the item library${examples.length ? `, including ${examples.join(', ')}` : ''}.`);
    } else {
      statements.push('No item in the pinned base and unique catalog uses this tag.');
    }

    if (crafting === true) {
      statements.push('Check the recipe or modifier for its full item requirements.');
    }

    const relatedIds = use
      ? [...use.coTags.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([tag]) => `tag:${tag}`)
        .filter(id => terms.has(id))
      : [];
    const sourceUrl = sourceTerm.sourceRefs.find(source => source.url)?.url;

    return {
      name: displayName(sourceTerm),
      definition: statements.join('\n\n'),
      relatedIds,
      aliases: [...new Set([...(sourceTerm.aliases || []), raw])],
      ...(internal ? { internal: true } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
    };
  };
}
