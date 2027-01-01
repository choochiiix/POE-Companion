import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Axe, BowArrow, CharacterIcon, Compass, Flame, Gem, Layers, NotebookPen, Shield, Skull, Sparkles, Sword, Wand, Waypoints } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { isRecord } from '../character-model';
import { useLab } from '../intelligence/lab';
import { exploreSkill } from '../interactions';
import { openItem, openTool } from '../tools';
import { recordSourceLabel, type SkillRecord, type ItemRecord, type TreeNode } from '../theory-data';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import type { BoardNode, Sources } from './types';
import { mechanicEdgeLabel, resolveCard, textLines, type ResolvedCard } from './source-card-model';
import './source-card.css';

type Props = { node: BoardNode; data: Sources };
let spritePromise: Promise<Poe2SpriteLookup> | undefined;
export function PassiveArt({ node }: { node: TreeNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof node.icon !== 'string') return;
    let live = true;
    spritePromise ??= loadPoe2TreeAssets(['skills', 'skills-disabled']);
    spritePromise.then(lookup => {
      if (!live || !canvas.current) return;
      const type = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
      const icon = lookup('skills', type + 'Active:' + node.icon) ?? lookup('skills', 'normalActive:' + node.icon) ??
        lookup('skills-disabled', type + 'Inactive:' + node.icon) ?? lookup('skills-disabled', 'normalInactive:' + node.icon);
      if (!icon) return;
      const ctx = canvas.current.getContext('2d');
      if (!ctx) return;
      const { image, rect } = icon;
      ctx.clearRect(0, 0, 96, 96);
      ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, 96, 96);
      setReady(true);
    }).catch(() => {});
    return () => { live = false; };
  }, [node.id, node.icon, node.isKeystone, node.isNotable]);
  return <span className="board-source-symbol"><canvas ref={canvas} width={96} height={96} hidden={!ready} aria-hidden="true"/>
    {!ready && <Waypoints size={27} aria-hidden="true"/>}</span>;
}

function Portrait({ node, source }: { node: BoardNode; source: ResolvedCard }) {
  if (source.skill || source.item) {
    return <Artwork kind={node.kind === 'skill' || node.kind === 'support' ? node.kind : 'item'} src={source.art} name={source.title} className="board-source-artwork"/>;
  }
  if (source.passive) return <PassiveArt key={source.passive.id} node={source.passive}/>;
  const buildClass = source.build?.build.className;
  const Icon = node.kind === 'note' ? NotebookPen : node.kind === 'passive' ? Waypoints :
    node.kind === 'build' ? buildClass === 'Warrior' ? Axe : buildClass === 'Ranger' ? BowArrow :
      buildClass === 'Witch' ? Skull : buildClass === 'Sorceress' ? Wand : buildClass === 'Mercenary' ? Sword : CharacterIcon :
    node.kind === 'mechanic' ? source.mechanic?.group === 'Ailments' ? Flame : source.mechanic?.group === 'Defence' ? Shield :
      source.mechanic?.group === 'Skill delivery' ? Compass : source.mechanic?.group === 'Resources' ? Layers : Sparkles :
    node.kind === 'unique' || node.kind === 'base' ? Sword : Gem;
  return <span className="board-source-symbol"><Icon size={28} strokeWidth={1.6} aria-hidden="true"/></span>;
}

export function CardHeading({ node, data, compact }: Props & { compact?: boolean }) {
  const lab = useLab();
  const source = resolveCard(node, data, [...lab.entries, ...lab.checkpointEntries]);
  if (compact) return <span className="board-source-inspector-heading" data-kind={node.kind}>
    <Portrait node={node} source={source}/>
    <span><small>{source.category}</small><strong>{source.title}</strong></span>
  </span>;
  return <SourceHeading node={node} source={source}/>;
}

function SourceHeading({ node, source }: { node: BoardNode; source: ResolvedCard }) {
  return <header className="board-source-inspector-heading" data-kind={node.kind}>
    <Portrait node={node} source={source}/>
    <div><small>{source.category}</small><h3>{source.title}</h3></div>
  </header>;
}

// Draft annotations include the entire relationship. Preview the matched
// modifier on the board and keep the full annotation in the editor.
function preview(node: BoardNode, source: ResolvedCard) {
  if (node.kind === 'note') return source.detail;
  if (source.unavailable) return 'Source unavailable';
  const prefix = source.title + ' · ';
  const annotation = node.note?.startsWith(prefix) ? node.note.slice(prefix.length) : node.note;
  if (annotation && !(node.kind === 'support' && /^Pinned source type rules allow pairing with .+\.$/.test(annotation))) {
    if (node.note?.startsWith(prefix) && (source.item || source.passive)) {
      const match = annotation.match(/^(.+?)\. .+? matches the .+? scope\./);
      if (match) return match[1];
    }
    return annotation;
  }
  const gem = source.skill;
  const definition = gem?.skillDefinitions?.length === 1 ? gem.skillDefinitions[0] : undefined;
  if (definition?.statSets?.length === 1) {
    const lines = textLines(definition.statSets[0]?.staticLines);
    if (lines.length) return lines.map(line => gem?.kind === 'support'
      ? line.replace(/^Supported Skills have /i, '') : line).join('\n');
  }
  return source.detail || 'Local source record';
}

export function SourceCard({ node, data }: Props) {
  const lab = useLab();
  const source = resolveCard(node, data, [...lab.entries, ...lab.checkpointEntries]);
  return <div className="board-source-card" data-kind={node.kind} data-unavailable={source.unavailable || undefined}>
    <div className="board-source-art"><Portrait node={node} source={source}/></div>
    <div className="board-source-copy">
      <small>{source.category}</small>
      <strong>{source.title}</strong>
    </div>
    <p>{preview(node, source)}</p>
  </div>;
}

function Lines({ lines, fallback = 'No source lines listed.' }: { lines: string[]; fallback?: string }) {
  return lines.length ? <ul className="board-source-lines">{lines.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p className="board-source-muted">{fallback}</p>;
}
function Facts({ values }: { values: [string, unknown][] }) {
  const known = values.filter(([, value]) => value !== undefined && value !== null && value !== '');
  return known.length ? <dl className="board-source-facts">{known.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{String(value)}</dd></div>)}</dl> : null;
}
function LevelSource({ set }: { set: SkillRecord['skillDefinitions'][number]['statSets'][number] }) {
  const [selected, select] = useState(0);
  const level = set.levels[selected] ?? set.levels[0];
  return <details className="board-source-disclosure">
    <summary>{set.label || set.id} · {set.levels.length} source levels</summary>
    <Lines lines={textLines(set.staticLines)} fallback="No static stat lines."/>
    {level && <>
      <label>Gem level<Select value={String(selected)} onChange={event => select(Number(event.target.value))}>
        {set.levels.map((row, index) => <option key={index} value={String(index)}>{String(row.level)}</option>)}
      </Select></label>
      <Facts values={[['Required level', level.requiredLevel], ...Object.entries(level.costs ?? {}), ...Object.entries(level.reservations ?? {})]}/>
      <Lines lines={textLines(level.statLines)}/>
    </>}
    {!!set.qualityLines?.length && <><h4>Quality effects</h4><Lines lines={textLines(set.qualityLines)}/></>}
    {!!set.alternateQualityLines?.length && <><h4>Alternate quality</h4><Lines lines={textLines(set.alternateQualityLines)}/></>}
  </details>;
}
function SkillDetails({ gem }: { gem: SkillRecord }) {
  return <>
    <p>{gem.description}</p>
    <Facts values={[['Class', gem.itemClass], ['Max level', gem.maxLevel], ['Max quality', gem.maxQuality], ['Drop level', gem.dropLevel], ['Released', gem.releaseState], ['Selectable', gem.selectable ? 'Yes' : 'No']]}/>
    {!!gem.tags.length && <div className="board-source-tags">{gem.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
    {!!gem.selectabilityReason && <p className="board-source-muted">{gem.selectabilityReason}</p>}
    {gem.skillDefinitions.map(definition => <details className="board-source-disclosure" key={definition.id}>
      <summary>{definition.displayName || definition.id}</summary>
      <p>{definition.description}</p>
      <Facts values={[['Cast time (ms)', definition.castTimeMs], ['Weapon restriction', definition.weaponRestrictions.join(', ')],
        ['Types', definition.types.join(', ')], ['Allowed support types', definition.supportRules?.allowedTypes?.join(', ')],
        ['Excluded support types', definition.supportRules?.excludedTypes?.join(', ')], ['Cost multiplier', definition.supportRules?.costMultiplier]]}/>
      {definition.statSets.map(set => <LevelSource key={set.id} set={set}/>)}
    </details>)}
  </>;
}
function ItemDetails({ item }: { item: ItemRecord }) {
  const variants = Array.isArray(item.variants) ? item.variants.filter(isRecord) : [];
  return <>
    <Facts values={[['Base', item.baseType], ['Class', item.itemClass], ['Rarity', item.rarity], ['Variant', item.variant], ['Level', item.level],
      ...Object.entries(item.requirements ?? {}).map(([key, value]) => ['Required ' + key, value] as [string, unknown])]}/>
    {!!item.detailStatus && <p className="board-source-muted">{String(item.detailStatus)}</p>}
    {!!textLines(item.properties).length && <><h4>Base properties</h4><Lines lines={textLines(item.properties)}/></>}
    <h4>Implicit modifiers</h4><Lines lines={textLines(item.implicit)}/>
    <h4>Explicit modifiers</h4><Lines lines={textLines(item.explicit)}/>
    {variants.map((variant, index) => <details key={String(variant.id ?? index)} className="board-source-disclosure">
      <summary>{String(variant.label ?? 'Variant')}</summary><Lines lines={[...textLines(variant.implicit), ...textLines(variant.explicit)]}/>
    </details>)}
    {!!item.tags?.length && <div className="board-source-tags">{item.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
    {!!item.flavorText && <p className="board-source-flavor">{item.flavorText}</p>}
  </>;
}
function BuildDetails({ source }: { source: NonNullable<ResolvedCard['build']> }) {
  const build = source.build;
  const equipment = isRecord(build.equipment) ? build.equipment : {};
  const activeSet = typeof build.weaponSet === 'number' ? build.weaponSet : 1;
  const weapons = isRecord(build.weaponSets) && isRecord(build.weaponSets[String(activeSet)]) ? build.weaponSets[String(activeSet)] as Record<string, unknown> : {};
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : [];
  return <>
    <Facts values={[['Class', build.className], ['Ascendancy', build.ascendancy], ['Level', build.level], ['Weapon set', activeSet]]}/>
    <h4>Equipment</h4>
    <Facts values={Object.entries({ ...equipment, ...weapons }).map(([slot, item]) => [slot.replaceAll('-', ' '), isRecord(item) ? item.name ?? item.baseType : 'Empty'] as [string, unknown])}/>
    <h4>Skill groups</h4>
    <Lines lines={groups.map(group => [group.name ?? group.skillId, typeof group.level === 'number' ? 'Lv ' + group.level : '', typeof group.weaponSet === 'number' ? 'Set ' + group.weaponSet : ''].filter(Boolean).join(' · '))}/>
  </>;
}

/** Use an existing mounted catalog's local reveal event after its route data is available. */
function revealLocal(route: 'skills' | 'tree', kind: 'Gem' | 'Passive', id: string) {
  const marker = route === 'skills' ? '.poe2-skill-results' : '.poe2-tree-canvas';
  openTool(route);
  let timer: ReturnType<typeof setTimeout>;
  const observer = new MutationObserver(check);
  function cleanup() { observer.disconnect(); clearTimeout(timer); window.removeEventListener('hashchange', check); }
  function check() {
    if (location.hash !== '#' + route) { cleanup(); return; }
    if (!document.querySelector('.poe2-page[data-page="' + route + '"]:not([hidden]) ' + marker)) return;
    cleanup();
    window.dispatchEvent(new CustomEvent('poe2:reveal', { detail: { kind, id } }));
  }
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter:['hidden'] });
  window.addEventListener('hashchange', check);
  timer = setTimeout(cleanup, 5000);
  requestAnimationFrame(check);
}

export function SourceInspector({ node, data, showHeading = true }: Props & { showHeading?: boolean }) {
  const lab = useLab();
  const source = resolveCard(node, data, [...lab.entries, ...lab.checkpointEntries]);
  const openSource = () => {
    if (source.item) openItem(node.kind === 'unique' ? 'Unique' : 'Base', source.item.id);
    else if (source.skill?.kind === 'active') exploreSkill(source.skill.id);
    else if (source.skill) revealLocal('skills', 'Gem', source.skill.id);
    else if (source.passive) revealLocal('tree', 'Passive', source.passive.id);
    else if (source.mechanic || source.term) openTool('mechanics');
    else if (source.build) {
      if (lab.entries.some(entry => entry.id === source.build!.id)) lab.select(source.build.id);
      openTool('overview');
    }
  };
  return <section className="board-source-inspector" aria-label="Selected card source">
    {showHeading && <SourceHeading node={node} source={source}/>}
    {node.note && <section className="board-source-note"><h4>Board note</h4><p>{node.note}</p></section>}
    {source.unavailable && <p role="status">This source is absent from the local snapshot or build store. The board card remains available.</p>}
    {source.skill && <SkillDetails gem={source.skill}/>}
    {source.item && <ItemDetails item={source.item}/>}
    {source.passive && <>
      <Facts values={[['Type', source.passive.type], ['Class', source.passive.className], ['Ascendancy', source.passive.ascendancyName], ['Connected nodes', source.passive.links?.length]]}/>
      <h4>Passive effects</h4><Lines lines={textLines(source.passive.stats)}/>
      {Array.isArray(source.passive.variantEffects) && source.passive.variantEffects.filter(isRecord).map((variant, index) =>
        <details className="board-source-disclosure" key={index}><summary>{String(variant.skillName ?? variant.effectId ?? 'Variant')}</summary><Lines lines={textLines(variant.stats)}/></details>)}
    </>}
    {source.mechanic && <>
      <p>{source.mechanic.summary}</p>
      {source.mechanic.edges.map((edge, index) => <article key={index} className="board-source-mechanic-edge">
        <strong>{mechanicEdgeLabel(edge.from)} → {mechanicEdgeLabel(edge.to)}</strong><small>{edge.kind} · {edge.evidence}</small>
        <p>{edge.note}</p><small>{edge.condition}</small>
        <details className="board-source-disclosure"><summary>Source terms</summary><Lines lines={edge.sourceIds}/></details>
      </article>)}
    </>}
    {source.term && <><p>{source.term.definition}</p><Lines lines={source.term.conditions ?? []}/><Lines lines={source.term.stats ?? []}/></>}
    {source.build && <BuildDetails source={source.build}/>}
    {(source.skill || source.item || source.passive || source.mechanic || source.term || source.build) &&
      <Button variant="outline" size="sm" onClick={openSource}>{
        source.skill?.kind === 'active' ? 'Explore skill' : source.skill ? 'Open in Skills' : source.item ? 'Open in Item library' :
        source.passive ? 'Reveal in passive tree' : source.mechanic || source.term ? 'Open mechanic browser' :
        source.build?.id.startsWith('checkpoint:') ? 'Open Build Studio' : 'Open this build'
      }</Button>}
    <details className="board-source-disclosure"><summary>Source reference</summary><p>{node.sourceId || 'Local note'}</p>
      {(source.skill || source.item || source.passive) && <p>{recordSourceLabel(source.skill?.source ?? source.item?.source ?? source.passive?.source)}</p>}
      {source.term?.sourceRefs.map((ref, index) => <p key={index}>{recordSourceLabel(ref)}</p>)}
    </details>
  </section>;
}
