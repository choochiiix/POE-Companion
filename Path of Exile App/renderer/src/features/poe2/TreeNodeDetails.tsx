import { useState } from 'react';
import { fetchJson } from '@/adapters/api';
import type { IndexedTreeNode } from './tree-model';
import type { Poe2SpriteLookup } from './tree-assets';
import type { TheoryTerm } from './theory-data';

const termPattern = /\[([^\]|]+)(?:\|([^\]]+))?\]/g;

export function nodeText(text: string) {
  return text.replace(termPattern, (_, id, label) => label || id)
    .replace(/<underline>\{([^}]+)\}/g, '$1');
}

function Effect({ text }: { text: string }) {
  const chunks = text.split(/(\[[^\]]+\]|<underline>\{[^}]+\}|[+-]?\d+(?:\.\d+)?%?)/g);
  return <p className="poe2-tree-stat">{chunks.map((chunk, index) => {
    if (chunk.startsWith('[') || chunk.startsWith('<underline>')) {
      return <strong key={index}>{nodeText(chunk)}</strong>;
    }
    return /\d/.test(chunk) ? <b key={index}>{chunk}</b> : chunk;
  })}</p>;
}

type Glossary = Map<string, Pick<TheoryTerm, 'name' | 'definition'>>;
let glossary: Promise<Glossary> | undefined;

function loadGlossary() {
  glossary ??= fetchJson<{ terms: TheoryTerm[] }>('/poe2/theory/index.json').then(({ terms }) => {
    const result: Glossary = new Map();
    for (const { id, name, definition } of terms) {
      if (id.startsWith('keyword:') && definition) result.set(id.slice(8), { name, definition });
    }
    return result;
  }).catch(error => {
    glossary = undefined;
    throw error;
  });
  return glossary;
}

function Keywords({ lines }: { lines: string[] }) {
  const [terms, setTerms] = useState<Glossary>();
  const [failed, setFailed] = useState(false);
  const ids = [...new Set(lines.flatMap(line => Array.from(line.matchAll(termPattern), match => match[1]!)))];
  if (!ids.length) return null;
  const entries = ids.flatMap(id => terms?.get(id) ?? []);
  return <details className="tree-keywords" onToggle={event => {
    if (!event.currentTarget.open || terms) return;
    setFailed(false);
    loadGlossary().then(setTerms, () => setFailed(true));
  }}>
    <summary>Explain keywords</summary>
    {entries.map(({ name, definition }) => <div key={name}>
      <strong>{name}</strong>
      <p>{nodeText(definition)}</p>
    </div>)}
    {!entries.length && <p>{failed ? 'Close and reopen to retry loading definitions.'
      : terms ? 'No matching definitions in the local glossary.' : 'Loading definitions…'}</p>}
  </details>;
}

const kinds = {
  classStart: 'Class start', ascendancyStart: 'Ascendancy start', jewelSocket: 'Jewel socket',
  attribute: 'Attribute', variant: 'Choose an effect', choiceParent: 'Choice',
  choiceOption: 'Choice', masteryMarker: 'Mastery', small: 'Passive',
  notable: 'Notable', keystone: 'Keystone',
};

function fallback(node: IndexedTreeNode) {
  switch (node.type) {
    case 'classStart': return 'Starting point for this class. No passive point required.';
    case 'ascendancyStart': return 'Starting point for this ascendancy. No ascendancy point required.';
    case 'jewelSocket': return 'Allocate this socket to use a jewel here.';
    case 'masteryMarker': return 'This marker identifies a group of passives.';
    default: return 'No modifier is listed for this node.';
  }
}

export function TreeNodeDetails({ node, sprites, variant, allocated, connected }: {
  node: IndexedTreeNode;
  sprites?: Poe2SpriteLookup;
  variant?: number;
  allocated: boolean;
  connected: boolean;
}) {
  const type = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
  const sprite = node.icon && (sprites?.('skills', type + 'Active:' + node.icon)
    ?? sprites?.('skills', 'normalActive:' + node.icon));
  const effect = node.variantEffects?.find(entry => entry.effectId === variant) ?? node.variantEffects?.[0];
  const lines = [...new Set([...node.stats, ...effect?.stats ?? []].filter(Boolean))];
  return <>
    <header className="tree-node-heading">
      {sprite && <svg width="48" height="48" aria-hidden="true"
        viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
        <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
      </svg>}
      <div>
        <span className="eyebrow">{kinds[node.type] ?? 'Passive'}</span>
        <h2>{node.name || kinds[node.type] || 'Passive'}</h2>
        <p>{node.ascendancyName || 'Passive tree'} · {allocated ? 'Allocated' : connected ? 'Connected' : 'Not connected'}</p>
      </div>
    </header>
    <div className="tree-node-effects">
      {lines.length ? lines.map(line => <Effect key={line} text={line}/>) : <p>{fallback(node)}</p>}
    </div>
    <Keywords lines={lines}/>
  </>;
}
