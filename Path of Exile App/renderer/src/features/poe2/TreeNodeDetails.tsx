import { useEffect, useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { fetchJson } from '@/adapters/api';
import type { IndexedTreeNode } from './tree-model';
import type { Poe2SpriteLookup } from './tree-assets';
import type { TheoryTerm } from './theory-data';

const termPattern = /\[([^\]|]+)(?:\|([^\]]+))?\]/g;

export function nodeText(text: string) {
  return text.replace(termPattern, (_, id, label) => label || id)
    .replace(/<underline>\{([^}]+)\}/g, '$1');
}

type Property = { name: string; values: [string, number][] };
type Preview = {
  properties: Property[];
  weaponRequirements?: Property[];
  requirements?: Property[];
  icon?: string;
  secDescrText: string;
  gemTabs: { name?: string; pages: {
    skillName: string; properties?: Property[]; description?: string; stats?: string[];
  }[] }[];
};

let previews: Promise<Record<string, Preview>> | undefined;
function loadPreviews() {
  return previews ??= fetchJson<Record<string, Preview>>('/poe2/tree/skill-previews.json')
    .catch(error => { previews = undefined; throw error; });
}

function Facts({ rows, prefix = '' }: { rows?: Property[]; prefix?: string }) {
  if (!rows?.length) return null;
  return <div className="tree-skill-facts">{rows.map(({ name, values }, i) =>
    <span key={i}>{prefix}{nodeText([name, values.map(([value]) => value).join(', ')].filter(Boolean).join(' '))}</span>
  )}</div>;
}

function SkillLink({ name }: { name: string }) {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 930px)').matches);
  const [open, setOpen] = useState(false);
  const [skill, setSkill] = useState<Preview>();
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const id = useId();
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 930px)');
    const resize = () => setNarrow(media.matches);
    media.addEventListener('change', resize);
    return () => {
      media.removeEventListener('change', resize);
      window.clearTimeout(timer.current);
    };
  }, []);
  function show() {
    cancel();
    setOpen(true);
    if (skill || open) return;
    setFailed(false);
    loadPreviews().then(data => {
      setSkill(data[name]);
      setFailed(!data[name]);
    }, () => setFailed(true));
  }
  function leave() {
    cancel();
    timer.current = window.setTimeout(() => setOpen(false), 200);
  }
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Anchor asChild>
      <button type="button" className="tree-skill-link" aria-haspopup="dialog"
        aria-expanded={open} aria-controls={open ? id : undefined}
        onPointerEnter={event => { if (event.pointerType === 'mouse') show(); }}
        onPointerLeave={event => { if (event.pointerType === 'mouse') leave(); }}
        onFocus={show} onClick={event => {
          show();
          if (!event.detail) requestAnimationFrame(() => document.getElementById(id)?.focus());
        }}>{name}</button>
    </Popover.Anchor>
    <Popover.Portal>
      <Popover.Content id={id} className="tree-skill-preview" aria-label={name}
        side={narrow ? 'top' : 'left'} sideOffset={8} collisionPadding={12} sticky="always"
        onPointerEnter={cancel} onPointerLeave={event => { if (event.pointerType === 'mouse') leave(); }}
        onOpenAutoFocus={event => event.preventDefault()}
        onEscapeKeyDown={event => {
          // The canvas may still hold focus when the preview opened on hover.
          event.stopPropagation();
          if (document.activeElement?.id === id) document.querySelector<HTMLButtonElement>('[aria-controls="' + id + '"]')?.focus();
        }}
        onCloseAutoFocus={event => event.preventDefault()}>
        <header>{skill?.icon && <img src={skill.icon} alt="" width="42" height="42"/>}
          <div><small>Granted skill</small><h3>{name}</h3></div>
        </header>
        {skill ? <>
          <Facts rows={skill.properties}/>
          <Facts rows={skill.requirements} prefix="Requires "/>
          <Facts rows={skill.weaponRequirements} prefix="Requires "/>
          <p>{nodeText(skill.secDescrText)}</p>
          {skill.gemTabs.flatMap(tab => tab.pages.map(page => ({ ...page, title: page.skillName || tab.name })))
            .map((page, index) => <section key={index}>
              {page.title !== name && <h4>{page.title}</h4>}
              <Facts rows={page.properties}/>
              {page.description && <p>{nodeText(page.description)}</p>}
              {page.stats?.map((line, i) => <div key={i}>{nodeText(line)}</div>)}
            </section>)}
        </> : <p>{failed ? 'Skill data unavailable. Reopen to retry.' : 'Loading skill…'}</p>}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}

function Effect({ text }: { text: string }) {
  const chunks = text.split(/(\[[^\]]+\]|<underline>\{[^}]+\}|[+-]?\d+(?:\.\d+)?%?)/g);
  return <p className="poe2-tree-stat">{chunks.map((chunk, index) => {
    if (chunk.startsWith('<underline>') && text.includes('Grants Skill:')) {
      return <SkillLink key={index} name={nodeText(chunk)}/>;
    }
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

export function TreeNodeDetails({ node, sprites, variant, allocated, connected, pinned }: {
  pinned: boolean;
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
        <p className="tree-node-context">
          <span className="tree-node-state" data-state={allocated ? 'allocated' : connected ? 'connected' : 'unconnected'}>
            {allocated ? 'Allocated' : connected ? 'Path connected' : 'Not connected'}
          </span>
          <span>{node.ascendancyName || 'Shared passive tree'}</span>
        </p>
      </div>
    </header>
    <div className="tree-node-effects" inert={!pinned}>
      {lines.length ? lines.map(line => <Effect key={line} text={line}/>) : <p>{fallback(node)}</p>}
    </div>
    {pinned && <Keywords lines={lines}/>}
  </>;
}
