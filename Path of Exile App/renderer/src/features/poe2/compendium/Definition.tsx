import { Fragment, type ReactNode } from 'react';
import { Tooltip } from 'radix-ui';
import { ChevronRight, Quote } from '@/components/ui/icons';
import { EquipmentCard } from '../EquipmentCard';
import type { ResearchRecord } from '../research/research-model';
import { ReferenceArtwork } from './Library';
import { guides } from './mechanics';
import { plain, readable, type ReferenceEntry } from './library-model';

type Props = {
  entry: ReferenceEntry;
  entries: Map<string, ReferenceEntry>;
  resolve: (label: string) => ResearchRecord | undefined;
  onOpen: (id: string) => void;
};

// Only apply the full mechanic to known matching effects. An immunity or a
// monster-specific variant may link to the same keyword with different rules.
const detailedStatuses = new Set([
  'status:ignited', 'status:chilled', 'status:frozen', 'status:shocked', 'status:poison',
  'status:bleeding', 'status:onslaught', 'status:arcane_surge', 'status:withered',
  'status:unholy_might', 'status:tailwind', 'status:flammability_ignite_chance_buildup',
]);

function TermLink({ target, label, onOpen }: {
  target: ReferenceEntry; label: string; onOpen: Props['onOpen'];
}) {
  const text = plain(target.preview || target.definition);
  const preview = text.split(/(?<=\.)\s+/)[0];
  return <Tooltip.Root>
    <Tooltip.Trigger asChild>
      <button type="button" className="poe2-research-inline" onClick={() => onOpen(target.id)}>{label}</button>
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content className="codex-tooltip" sideOffset={8} collisionPadding={12}>
        <ReferenceArtwork entry={target}/>
        <div><small>{target.category}</small><strong>{target.name}</strong></div>
        <p>{preview.length > 210 ? preview.substring(0, 207).replace(/\s+\S*$/, '') + '…' : preview}</p>
        <Tooltip.Arrow/>
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>;
}

// A compact first sentence makes a longer entry easier to scan without losing
// the remainder of the source paragraph or splitting decimal values and links.
function separateLead(sections: string[]) {
  const [first = '', ...rest] = sections;
  if (first.length < 158) return sections;
  const sentence = /[.!?]\s+(?![^[]*\])/.exec(first);
  if (!sentence) return sections;
  return [first.slice(0, sentence.index + 1), first.slice(sentence.index + 1).trim(), ...rest];
}

function withValues(text: string) {
  return text.split(/([+−-]?\d+(?:[.,]\d+)?%?(?: seconds?| metres?)?)/g)
    .map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part);
}

/** Preserve game links, but only underline the first occurrence in each paragraph. */
function passage(text: string, { entry, entries, resolve, onOpen }: Props) {
  const nodes: ReactNode[] = [];
  const seen = new Set<string>([entry.id]);
  let offset = 0;
  for (const match of text.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) {
    const start = match.index;
    nodes.push(<Fragment key={'part' + start}>{withValues(text.slice(offset, start))}</Fragment>);
    const label = match[2] || match[1];
    const ref = resolve(match[1]);
    const target = ref && entries.get(ref.id);
    if (target && !target.internal && !seen.has(target.id)) {
      nodes.push(<TermLink key={start} target={target} label={label} onOpen={onOpen}/>);
      seen.add(target.id);
    } else nodes.push(label);
    offset = start + match[0].length;
  }
  nodes.push(<Fragment key="end">{withValues(text.slice(offset))}</Fragment>);
  return nodes;
}

function TextBlock({ paragraph, context }: { paragraph: string; context: Props }) {
  const list = paragraph.split(/(?:^|\n)\s*•\s*/);
  const first = list.shift();
  return <>
    {first && <p>{passage(first, context)}</p>}
    {!!list.length && <ul>{list.map((line, i) => <li key={i}>{passage(line, context)}</li>)}</ul>}
  </>;
}

export function Definition(context: Props) {
  const { entry, entries, resolve, onOpen } = context;
  const mechanic = entry.mechanic && entries.get(entry.mechanic);
  const source = mechanic && !mechanic.internal && detailedStatuses.has(entry.id) ? mechanic : entry;
  const variants = (entry.variants || []).map(id => entries.get(id))
    .filter((item): item is ReferenceEntry => !!item && item.id !== entry.id);
  const guide = source.kind === 'keyword' ? guides[source.id.slice(8)] : undefined;
  const sections = separateLead(source.definition.split(/\n\s*\n/).filter(Boolean));
  const lead = guide?.lead || sections[0];
  const paragraphs = guide?.paragraphs ?? (guide?.lead ? sections : sections.slice(1));
  const related = new Map<string, ReferenceEntry>();
  if (mechanic && !mechanic.internal && source === entry) related.set(mechanic.id, mechanic);
  for (const text of [entry.definition, source.definition, lead, ...paragraphs]) {
    for (const match of text.matchAll(/\[([^\]|]+)(?:\|[^\]]+)?\]/g)) {
      const record = resolve(match[1]);
      const other = record && entries.get(record.id);
      if (other && other.id !== entry.id && other.id !== source.id && !other.internal) related.set(other.id, other);
    }
  }
  return <Tooltip.Provider delayDuration={220} skipDelayDuration={350}>
    {entry.internal && <p className="codex-notice">Source only · This entry may be unused or incomplete.</p>}
    {entry.updated && <p className="codex-notice">{entry.original ? 'Updated for 1.0.1 · See sources for the original wording.' : 'Added in the 1.0.1 reference update'}</p>}
    {entry.equipment ? <div className="poe2-guide-equipment"><EquipmentCard item={entry.equipment} source="Compendium"/></div> :
      <div className="codex-article">
        <div className="codex-lead"><TextBlock paragraph={lead} context={context}/></div>
        {guide?.facts && <dl className="codex-facts" aria-label="Default values">
          {guide.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>}
        {!!paragraphs.length && <section className="codex-explainer">
          {guide?.facts && <h3>How it works</h3>}
          {paragraphs.map((paragraph, i) => <TextBlock key={i} paragraph={paragraph} context={context}/>)}
        </section>}
        {guide?.example && <aside className="codex-example">
          <Quote size={17} aria-hidden/><div><h3>Example</h3><p>{passage(guide.example, context)}</p></div>
        </aside>}
      </div>}
    {!!variants.length && <details key={'variants-' + entry.id} className="poe2-compendium-source-details">
      <summary>Other versions of this effect ({variants.length})</summary>
      <div className="poe2-compendium-related">
        {variants.map(other => <button type="button" key={other.id} onClick={() => onOpen(other.id)}>
          <span>{plain(other.definition)}<small>{other.id}</small></span><ChevronRight size={14} aria-hidden/>
        </button>)}
      </div>
    </details>}
    {!!entry.tags.length && <div className="poe2-compendium-tags" aria-label="Tags">
      {entry.tags.map(tag => <span key={tag}>{readable(tag).replaceAll('_', ' ')}</span>)}
    </div>}
    {related.size > 0 && <section className="codex-see-also" aria-label="Related terms">
      <h3>Related terms</h3>
      <div>{[...related.values()].slice(0, 6).map(other => <button key={other.id} type="button" onClick={() => onOpen(other.id)}>
        <ReferenceArtwork entry={other}/><span>{other.name}{entry.name === other.name && <small> · {other.category}</small>}</span><ChevronRight size={14} aria-hidden/>
      </button>)}</div>
    </section>}
  </Tooltip.Provider>;
}
