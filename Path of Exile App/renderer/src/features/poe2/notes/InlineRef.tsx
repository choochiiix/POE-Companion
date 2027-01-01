import { useEffect, useId, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, CharacterIcon, Compass, Gem, ItemLibraryIcon, NotebookPen, Sparkles, Waypoints } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { SourceInspector } from '../canvas/SourceCard';
import { sendToCanvas } from '../canvas/send';
import type { Sources } from '../canvas/types';
import { useLab } from '../intelligence/lab';
import { recordSourceLabel, type TreeNode } from '../theory-data';
import { openTool } from '../tools';
import { reveal } from '../discovery/reveal';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { canvasNode, resolveInline, useCurrencyReference, type InlineSource } from './inline-source';
import type { NoteLink } from './types';
import './inline-ref.css';
import { readLiveNotebook, subscribeNotebook } from './bridge';

type Props = { link: NoteLink; data: Sources; onSelect: (link: NoteLink) => void };
let passiveSprites: Promise<Poe2SpriteLookup> | undefined;

function PassiveThumbnail({ node }: { node: TreeNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof node.icon !== 'string') return;
    let live = true;
    passiveSprites ??= loadPoe2TreeAssets(['skills', 'skills-disabled']);
    passiveSprites.then(lookup => {
      if (!live || !canvas.current) return;
      const type = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
      const sprite = lookup('skills', type + 'Active:' + node.icon) ?? lookup('skills', 'normalActive:' + node.icon) ??
        lookup('skills-disabled', type + 'Inactive:' + node.icon) ?? lookup('skills-disabled', 'normalInactive:' + node.icon);
      const ctx = canvas.current.getContext('2d');
      if (!sprite || !ctx) return;
      ctx.clearRect(0, 0, 64, 64);
      ctx.drawImage(sprite.image, sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h, 0, 0, 64, 64);
      setReady(true);
    }).catch(() => {});
    return () => { live = false; };
  }, [node.id, node.icon, node.isKeystone, node.isNotable]);
  return <span className="notes-ref-symbol"><canvas width={64} height={64} ref={canvas} hidden={!ready} aria-hidden="true"/>
    {!ready && <Waypoints aria-hidden="true"/>}</span>;
}

function ReferenceArt({ link, source }: { link: NoteLink; source: InlineSource }) {
  if (source.skill || source.item || source.currency || source.art) {
    return <Artwork src={source.art} name={source.title || link.title || link.alias}
      kind={link.kind === 'skill' || link.kind === 'support' ? link.kind : 'item'} className="notes-ref-artwork"/>;
  }
  if (source.passive) return <PassiveThumbnail key={source.passive.id} node={source.passive}/>;
  const Icon = link.kind === 'note' ? NotebookPen : link.kind === 'build' ? CharacterIcon : link.kind === 'passive' ? Waypoints :
    link.kind === 'mechanic' || link.kind === 'term' ? Sparkles : link.kind === 'currency' ? Gem :
      link.kind === 'base' || link.kind === 'unique' ? ItemLibraryIcon : Compass;
  return <span className="notes-ref-symbol" aria-hidden="true">{link.kind === 'tag' ? '#' : <Icon/>}</span>;
}

function useReference(link: NoteLink, data: Sources) {
  const lab = useLab();
  const currency = useCurrencyReference(link.kind === 'currency', link.sourceId);
  const target = useSyncExternalStore(subscribeNotebook, () => link.kind === 'note' ? readLiveNotebook().notes.find(note => note.id === link.sourceId) : undefined);
  const local = resolveInline(link, data, link.kind === 'build' ? [...lab.entries, ...lab.checkpointEntries] : [], currency.row,
    currency.status === 'loading' || currency.status === 'idle');
  const source: InlineSource = link.kind === 'note' ? target ? { title: target.title || 'Untitled note', category: 'Notebook page', detail: target.body.replace(/\s+/g, ' ').trim().slice(0, 220) || 'Empty note' } : { ...local, detail: 'The target note is unavailable. Select to repair this link.', unavailable: true } : local;
  return { source, currency };
}

export function ExampleReference({ link, data, onSelect }: Props) {
  const { source } = useReference(link, data);
  return <button type="button" data-kind={link.kind} onClick={() => onSelect(link)}>
    <ReferenceArt link={link} source={source}/>
    <span><strong>{link.title}</strong><small>{source.category}</small></span>
    <ArrowRight size={14} aria-hidden="true"/>
  </button>;
}

export function InlineRef({ link, data, onSelect }: Props) {
  const { source } = useReference(link, data);
  const button = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; above: boolean }>();
  const focused = useRef(false);
  const hovered = useRef(false);
  const tooltipId = useId();
  const label = link.kind === 'tag' ? '#' + link.sourceId : link.alias || link.title || source.title;

  function show() {
    const anchor = button.current?.getBoundingClientRect();
    if (!anchor) return;
    const above = window.innerHeight - anchor.bottom < 185;
    setPosition({ left: Math.max(8, Math.min(anchor.left, window.innerWidth - 276)), top: above ? anchor.top - 6 : anchor.bottom + 6, above });
  }
  function hide() { setPosition(undefined); }
  useEffect(() => {
    if (!position) return;
    const refresh = () => {
      if (focused.current || hovered.current) show();
      else hide();
    };
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    return () => { window.removeEventListener('scroll', refresh, true); window.removeEventListener('resize', refresh); };
  }, [position !== undefined]);

  return <>
    <button ref={button} type="button" contentEditable={false} className="notes-inline-ref" data-kind={link.kind}
      data-unavailable={source.unavailable || undefined} aria-label={'Open ' + link.kind + ' reference ' + label}
      aria-describedby={position ? tooltipId : undefined}
      onPointerEnter={event => { if (event.pointerType !== 'touch') { hovered.current = true; show(); } }}
      onPointerLeave={() => { hovered.current = false; if (!focused.current) hide(); }}
      onFocus={() => { focused.current = true; show(); }}
      onBlur={() => { focused.current = false; if (!hovered.current) hide(); }}
      onKeyDown={event => { if (event.key === 'Escape' && position) { event.stopPropagation(); hide(); } }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); hide(); onSelect(link); }}>
      <ReferenceArt link={link} source={source}/>
      <span>{label}</span>
    </button>
    {position && createPortal(<div id={tooltipId} role="tooltip" className="notes-inline-tooltip" data-kind={link.kind}
      data-above={position.above} style={{ left: position.left, top: position.top }}>
      <div className="notes-inline-tooltip-heading"><ReferenceArt link={link} source={source}/><div><small>{source.category}</small><strong>{source.title || label}</strong></div></div>
      <p>{source.detail || 'Local source reference'}</p>
      <small className="notes-inline-tooltip-hint">{source.unavailable ? 'Source missing · reference retained' : link.kind === 'note' ? 'Select to open note' : 'Select to inspect reference'}</small>
    </div>, document.body)}
  </>;
}

function DetailHeading({ link, source }: { link: NoteLink; source: InlineSource }) {
  return <header className="notes-ref-detail-heading" data-kind={link.kind}>
    <ReferenceArt link={link} source={source}/>
    <div><small>{source.category}</small><h3>{source.title || link.title || link.alias}</h3></div>
  </header>;
}
function DetailFacts({ facts }: { facts: Array<[string, string | undefined]> }) {
  return <dl className="notes-ref-facts">{facts.filter(([, value]) => !!value).map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function openCurrency(id: string) {
  openTool('craft');
  let timer: ReturnType<typeof setTimeout>;
  const observer = new MutationObserver(check);
  function cleanup() { observer.disconnect(); clearTimeout(timer); window.removeEventListener('hashchange', check); }
  function check() {
    if (location.hash !== '#crafting') { cleanup(); return; }
    if (!document.querySelector('.poe2-page[data-page="crafting"]:not([hidden]) #poe2CraftingPanel')) return;
    cleanup();
    window.dispatchEvent(new CustomEvent('poe2:reveal', { detail: { kind: 'Currency', id } }));
  }
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('hashchange', check);
  timer = setTimeout(cleanup, 5000);
  requestAnimationFrame(check);
}
function addReferenceToCanvas(link: NoteLink, source: InlineSource) {
  const node = canvasNode(link);
  if (node) {
    sendToCanvas({ kind: node.kind, sourceId: link.sourceId, title: source.title || link.title || link.alias,
      ...(link.kind === 'note' ? { note: 'Notebook reference' } : {}) });
  } else {
    sendToCanvas({ kind: 'note', sourceId: link.sourceId, title: source.title || link.title || link.alias,
      note: [source.category, source.detail, 'Source: ' + link.sourceId].filter(Boolean).join('\n') });
  }
}

export function ReferenceDetail({ link, data, onSelect }: Props) {
  const { source, currency } = useReference(link, data);
  const node = canvasNode(link);
  const related: NoteLink[] = [];
  if (source.skill) {
    for (const id of source.skill.recommendedSupportIds ?? []) {
      const gem = data.skills?.gems?.find(gem => gem.id === id && gem.kind === 'support');
      if (gem) related.push({ kind: 'support', sourceId: gem.id, title: gem.name, alias: gem.name });
    }
  }
  if (source.term) {
    for (const id of source.term.relatedIds ?? []) {
      const term = data.theory?.terms?.find(term => term.id === id);
      if (term) related.push({ kind: 'term', sourceId: term.id, title: term.name, alias: term.name });
    }
  }

  const nativeInspector = node && !['currency','term','tag','note'].includes(link.kind);
  const body: ReactNode = node && nativeInspector ? <SourceInspector key={link.kind + ':' + link.sourceId} node={node} data={data} showHeading={false}/> : <>
    <p>{source.detail || 'Source reference'}</p>
    {source.currency && <>
      <DetailFacts facts={[
        ['Availability', source.currency.availability], ['Target families', source.currency.targetFamilies.join(', ')],
        ['Source', recordSourceLabel(source.currency.source)], ['Record', source.currency.id],
      ]}/>
      <Button variant="outline" size="sm" onClick={() => openCurrency(source.currency!.id)}><Gem size={14} aria-hidden="true"/>Open currency in Workshop</Button>
    </>}
    {source.term && <>
      {!!source.term.conditions?.length && <section><h4>Conditions</h4><ul>{source.term.conditions.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
      {!!source.term.stats?.length && <section><h4>Source effects</h4><ul>{source.term.stats.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
      <DetailFacts facts={[['Stack limit', source.term.stackLimit == null ? undefined : String(source.term.stackLimit)], ['Aliases', source.term.aliases?.join(', ')], ['Record', source.term.id]]}/>
      {!!source.term.sourceRefs?.length && <details className="notes-ref-detail-source"><summary>Source records</summary>{source.term.sourceRefs.map((ref, index) => <p key={index}>{recordSourceLabel(ref)}</p>)}</details>}
      <Button variant="outline" size="sm" onClick={() => reveal({
        kind: 'Glossary', route: 'compendium', id: link.sourceId,
      })}>Open Compendium</Button>
    </>}
    {link.kind === 'currency' && currency.status === 'error' && <Button variant="outline" size="sm" onClick={currency.retry}>Retry local currency catalog</Button>}
    {source.unavailable && <p className="notes-ref-missing" role="status">The saved reference is retained. Its source is unavailable in the local snapshot.</p>}
  </>;

  return <section className="notes-reference-detail" data-kind={link.kind} aria-label={'Reference details for ' + link.title}>
    <DetailHeading link={link} source={source}/>
    <div className="notes-ref-detail-actions">
      {link.alias !== source.title && <small>Linked as <strong>{link.alias}</strong></small>}
      <Button size="sm" variant="outline" onClick={() => addReferenceToCanvas(link, source)}>
        {node ? 'Add to Canvas' : 'Add Canvas note'}
      </Button>
    </div>
    {body}
    {!!related.length && <section className="notes-ref-related"><h4>Related references</h4>{related.slice(0, 8).map(entry =>
      <Button key={entry.kind + entry.sourceId} size="sm" variant="ghost" onClick={() => onSelect(entry)}>{entry.title}<ArrowRight size={13} aria-hidden="true"/></Button>)}</section>}
  </section>;
}
