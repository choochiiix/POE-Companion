import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Gem, Waypoints } from '@/components/ui/icons';
import { localArt } from '../canvas/source-card-model';
import { loadPoe2TreeAssets, type Poe2SpriteLookup } from '../tree-assets';
import { useCurrencyReference } from '../notes/inline-source';
import { inlineTokens, parseNote, type Block, type Inline } from '../notes/reader-model';
import type { NoteLink } from '../notes/types';
import type { GuideContext } from './types';
import './journal.css';

type Context = { links: ReadonlyMap<string, NoteLink>; guide: GuideContext };
let passiveArt: Promise<Poe2SpriteLookup> | undefined;

function PassiveIcon({ link, guide }: { link: NoteLink; guide: GuideContext }) {
  const nodes = guide.sources.tree?.nodes;
  const node = Array.isArray(nodes) ? nodes.find(node => node.id === link.sourceId) : nodes?.[link.sourceId];
  const [lookup, setLookup] = useState<Poe2SpriteLookup>();
  useEffect(() => {
    if (!node || typeof node.icon !== 'string') return;
    let live = true;
    passiveArt ??= loadPoe2TreeAssets(['skills']);
    passiveArt.then(value => { if (live) setLookup(() => value); }).catch(() => {});
    return () => { live = false; };
  }, [node?.id, node?.icon]);
  const type = node?.isKeystone ? 'keystone' : node?.isNotable ? 'notable' : 'normal';
  const sprite = typeof node?.icon === 'string'
    ? lookup?.('skills', type + 'Active:' + node.icon) ?? lookup?.('skills', 'normalActive:' + node.icon) : undefined;
  if (sprite) return <svg className="guide-journal-ref-art" viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')} aria-hidden="true">
    <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight}/>
  </svg>;
  return <Waypoints className="guide-journal-ref-art" aria-hidden="true"/>;
}

/** A print citation uses only a public exact-match artwork or the supplied alias.
 * It deliberately does not read saved builds, notebook contents or live Lab state. */
function Citation({ link, guide }: { link: NoteLink; guide: GuideContext }) {
  const currency = useCurrencyReference(link.kind === 'currency', link.sourceId);
  const gem = link.kind === 'skill' || link.kind === 'support'
    ? guide.data.skills.gems.find(gem => gem.id === link.sourceId &&
      gem.kind === (link.kind === 'support' ? 'support' : 'active')) : undefined;
  const item = link.kind === 'unique' || link.kind === 'base'
    ? (link.kind === 'unique' ? guide.data.items.uniques : guide.data.items.bases).find(item => item.id === link.sourceId)
    : undefined;
  const icon = localArt(gem?.icon ?? item?.icon ?? currency.row?.icon);
  const [failed, setFailed] = useState<string>();
  if (link.kind === 'build' || link.kind === 'note' || link.kind === 'tag') {
    return <span className="guide-journal-private-alias">{link.alias}</span>;
  }
  return <span className="guide-journal-ref" data-kind={link.kind}>
    {icon && icon !== failed
      ? <img className="guide-journal-ref-art" src={icon} alt="" loading="eager" decoding="sync" onError={() => setFailed(icon)}/>
      : link.kind === 'passive' ? <PassiveIcon link={link} guide={guide}/>
        : link.kind === 'currency' || link.kind === 'skill' || link.kind === 'support' || link.kind === 'unique' || link.kind === 'base'
          ? <Gem className="guide-journal-ref-art" aria-hidden="true"/>
          : <BookOpen className="guide-journal-ref-art" aria-hidden="true"/>}
    <span>{link.alias}</span>
  </span>;
}

function Pieces({ tokens, context }: { tokens: Inline[]; context: Context }) {
  return <>{tokens.map((token, index) => {
    let element: ReactNode;
    switch (token.kind) {
      case 'text': element = token.text; break;
      case 'code': element = <code>{token.text}</code>; break;
      case 'ref': {
        const link = context.links.get(token.text);
        element = link ? <Citation link={link} guide={context.guide}/> : <span className="guide-journal-unresolved">[[{token.text}]]</span>;
        break;
      }
      case 'tag': element = <span className="guide-journal-tag">#{token.text}</span>; break;
      // Link labels are part of the included note. URLs never become actions or hrefs.
      case 'link': element = <span className="guide-journal-link-label">{token.text}</span>; break;
      case 'strong': element = <strong><Pieces tokens={token.children} context={context}/></strong>; break;
      case 'em': element = <em><Pieces tokens={token.children} context={context}/></em>; break;
      case 'strike': element = <s><Pieces tokens={token.children} context={context}/></s>; break;
    }
    return <Fragment key={index}>{element}</Fragment>;
  })}</>;
}
function Text({ text, context }: { text: string; context: Context }) {
  return <Pieces tokens={inlineTokens(text)} context={context}/>;
}

function Blocks({ blocks, context }: { blocks: Block[]; context: Context }) {
  return <>{blocks.map((block, index) => {
    if (block.kind === 'heading') {
      const Heading = ('h' + Math.min(6, block.level + 3)) as 'h4' | 'h5' | 'h6';
      return <Heading key={index} data-level={block.level}><Text text={block.text} context={context}/></Heading>;
    }
    if (block.kind === 'paragraph') return <p key={index}><Text text={block.text} context={context}/></p>;
    if (block.kind === 'rule') return <hr key={index}/>;
    if (block.kind === 'code') return <div className="guide-journal-code" key={index}>
      {block.language && <small>{block.language}</small>}<pre><code>{block.text}</code></pre>
    </div>;
    if (block.kind === 'quote') return <blockquote key={index}><Blocks blocks={block.children} context={context}/></blockquote>;
    if (block.kind === 'list') {
      const List = block.ordered ? 'ol' : 'ul';
      return <List key={index} start={block.ordered ? block.start : undefined} className="guide-journal-list">
        {block.items.map((item, i) => <li key={i} className={item.checked !== undefined ? 'guide-journal-task' : undefined}>
          {item.checked !== undefined ? <div className="guide-journal-task-line" data-done={item.checked}>
            <span className="guide-journal-check" role="img" aria-label={item.checked ? 'Completed' : 'Incomplete'}>{item.checked ? '✓' : ''}</span>
            <span><Text text={item.text} context={context}/></span>
          </div> : <Text text={item.text} context={context}/>}
          {item.children.length > 0 && <Blocks blocks={item.children} context={context}/>}
        </li>)}
      </List>;
    }
    if (block.kind === 'table') return <div className="guide-journal-table-wrap" key={index}>
      <table><thead><tr>{block.headings.map((heading, i) => <th scope="col" key={i} style={{ textAlign: block.alignment[i] ?? 'left' }}>
        <Text text={heading} context={context}/></th>)}</tr></thead>
        <tbody>{block.rows.map((row, i) => <tr key={i}>{block.headings.map((_, j) => <td key={j} style={{ textAlign: block.alignment[j] ?? 'left' }}>
          <Text text={row[j] ?? ''} context={context}/></td>)}</tr>)}</tbody>
      </table>
    </div>;
    return null;
  })}</>;
}

function NoteArticle({ note, guide }: { note: GuideContext['notes'][number]; guide: GuideContext }) {
  const blocks = useMemo(() => parseNote(note.body), [note.body]);
  const links = useMemo(() => new Map(note.links.map(link => [link.alias, link])), [note.links]);
  const context = { links, guide };
  return <article className="guide-journal-note" aria-label={note.title || 'Journal note'}>
    <header className="guide-journal-note-heading"><span aria-hidden="true"><BookOpen size={18}/></span><h3>{note.title || 'Untitled note'}</h3></header>
    {blocks.length ? <Blocks blocks={blocks} context={context}/> : <p className="guide-journal-empty">No text recorded in this note.</p>}
  </article>;
}

export function Journal(props: GuideContext) {
  return <section className="guide-journal" aria-label="Selected build journal notes">
    {props.notes.length ? props.notes.map(note => <NoteArticle key={note.id} note={note} guide={props}/>) :
      <p className="guide-journal-empty">No notebook entries are included in this guide.</p>}
  </section>;
}
