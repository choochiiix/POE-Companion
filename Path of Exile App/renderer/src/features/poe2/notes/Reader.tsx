import { Fragment, useMemo, type ReactNode } from 'react';
import type { Sources } from '../canvas/types';
import type { Note, NoteLink } from './types';
import { InlineRef } from './InlineRef';
import { inlineTokens, parseNote, toggleTask, type Inline, type Block } from './reader-model';
import './reader-style.css';

type Props = {
  note: Note;
  data: Sources;
  onSelect: (link: NoteLink) => void;
  onTag: (tag: string) => void;
  onBody: (body: string) => void;
};
type Context = Omit<Props, 'note'> & { body: string; links: ReadonlyMap<string, NoteLink> };

function Pieces({ tokens, context }: { tokens: Inline[]; context: Context }) {
  return <>{tokens.map((token, index) => {
    let result: ReactNode;
    if (token.kind === 'text') result = token.text;
    else if (token.kind === 'code') result = <code>{token.text}</code>;
    else if (token.kind === 'ref') {
      const link = context.links.get(token.text);
      result = link ? <InlineRef link={link} data={context.data} onSelect={context.onSelect}/> :
        <span className="notes-reader-unresolved" title={'Unresolved exact alias: ' + token.text}>[[{token.text}]]</span>;
    } else if (token.kind === 'tag') result = <button className="notes-reader-tag" type="button" onClick={() => context.onTag(token.text)}>#{token.text}</button>;
    else if (token.kind === 'link') result = <a href={token.url} target="_blank" rel="noopener noreferrer">{token.text}</a>;
    else if (token.kind === 'strong') result = <strong><Pieces tokens={token.children} context={context}/></strong>;
    else if (token.kind === 'em') result = <em><Pieces tokens={token.children} context={context}/></em>;
    else if (token.kind === 'strike') result = <s><Pieces tokens={token.children} context={context}/></s>;
    return <Fragment key={index}>{result}</Fragment>;
  })}</>;
}
function Text({ text, context }: { text: string; context: Context }) {
  return <Pieces tokens={inlineTokens(text)} context={context}/>;
}

function Blocks({ blocks, context }: { blocks: Block[]; context: Context }) {
  return <>{blocks.map((block, index) => {
    if (block.kind === 'heading') {
      const Heading = ('h' + Math.min(6, block.level + 1)) as 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return <Heading key={index} data-level={block.level}><Text text={block.text} context={context}/></Heading>;
    }
    if (block.kind === 'paragraph') return <p key={index}><Text text={block.text} context={context}/></p>;
    if (block.kind === 'rule') return <hr key={index}/>;
    if (block.kind === 'code') return <div className="notes-reader-code" key={index}>
      {block.language && <header>{block.language}</header>}<pre><code>{block.text}</code></pre>
    </div>;
    if (block.kind === 'quote') return <blockquote key={index}><Blocks blocks={block.children} context={context}/></blockquote>;
    if (block.kind === 'list') {
      const List = block.ordered ? 'ol' : 'ul';
      return <List key={index} start={block.ordered ? block.start : undefined} className="notes-reader-list">
        {block.items.map((item, i) => <li key={i} className={item.checked !== undefined ? 'notes-reader-task' : undefined}>
          {item.checked !== undefined && item.marker !== undefined ? <div className={'notes-reader-task-line' + (item.checked ? ' is-done' : '')}>
            <input type="checkbox" checked={item.checked} aria-label={(item.checked ? 'Mark incomplete: ' : 'Mark complete: ') + item.text.slice(0, 180)}
              onChange={() => context.onBody(toggleTask(context.body, item.marker!))}/>
            <span><Text text={item.text} context={context}/></span>
          </div> : <Text text={item.text} context={context}/>}
          {item.children.length > 0 && <Blocks blocks={item.children} context={context}/>}
        </li>)}
      </List>;
    }
    if (block.kind === 'table') return <div className="notes-reader-table-wrap" key={index} tabIndex={0} aria-label="Scrollable note table">
      <table><thead><tr>{block.headings.map((heading, i) => <th scope="col" key={i} style={{ textAlign: block.alignment[i] ?? 'left' }}>
        <Text text={heading} context={context}/></th>)}</tr></thead>
        <tbody>{block.rows.map((row, i) => <tr key={i}>{block.headings.map((_, j) => <td key={j} style={{ textAlign: block.alignment[j] ?? 'left' }}>
          <Text text={row[j] ?? ''} context={context}/></td>)}</tr>)}</tbody>
      </table>
    </div>;
    return null;
  })}</>;
}

export function Reader({ note, data, onSelect, onTag, onBody }: Props) {
  const blocks = useMemo(() => parseNote(note.body), [note.body]);
  const links = useMemo(() => new Map(note.links.map(link => [link.alias, link])), [note.links]);
  const context = { body: note.body, links, data, onSelect, onTag, onBody };
  return <article className="notes-reader" aria-label="Note preview">
    {blocks.length ? <Blocks blocks={blocks} context={context}/> :
      <div className="notes-reader-empty"><p>This note is empty.</p><small>Write in the editor to see headings, tasks, source references and tags here.</small></div>}
  </article>;
}
