import { Fragment, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Popover } from 'radix-ui';
import { ChevronDown, ListTree, ArrowRight, Check } from '@/components/ui/icons';
import { tasksInBlocks } from './agenda-model';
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

type InlineContext = Pick<Context, 'links' | 'data' | 'onTag' | 'onSelect'>;

function Pieces({ tokens, context }: { tokens: Inline[]; context: InlineContext }) {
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
export function NoteText({ text, context }: { text: string; context: InlineContext }) {
  return <Pieces tokens={inlineTokens(text)} context={context}/>;
}

function Blocks({ blocks, context }: { blocks: Block[]; context: Context }) {
  return <>{blocks.map((block, index) => {
    if (block.kind === 'heading') {
      const Heading = ('h' + Math.min(6, block.level + 1)) as 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return <Heading key={index} data-level={block.level} tabIndex={-1}><NoteText text={block.text} context={context}/></Heading>;
    }
    if (block.kind === 'paragraph') return <p key={index}><NoteText text={block.text} context={context}/></p>;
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
            <span><NoteText text={item.text} context={context}/></span>
          </div> : <NoteText text={item.text} context={context}/>}
          {item.children.length > 0 && <Blocks blocks={item.children} context={context}/>}
        </li>)}
      </List>;
    }
    if (block.kind === 'table') return <div className="notes-reader-table-wrap" key={index} tabIndex={0} aria-label="Scrollable note table">
      <table><thead><tr>{block.headings.map((heading, i) => <th scope="col" key={i} style={{ textAlign: block.alignment[i] ?? 'left' }}>
        <NoteText text={heading} context={context}/></th>)}</tr></thead>
        <tbody>{block.rows.map((row, i) => <tr key={i}>{block.headings.map((_, j) => <td key={j} style={{ textAlign: block.alignment[j] ?? 'left' }}>
          <NoteText text={row[j] ?? ''} context={context}/></td>)}</tr>)}</tbody>
      </table>
    </div>;
    return null;
  })}</>;
}

function titleText(tokens: Inline[]): string {
  return tokens.map(token => 'children' in token ? titleText(token.children)
    : token.kind === 'tag' ? '#' + token.text : token.text).join('');
}

function ReadingGuide({ blocks, article }: { blocks: Block[]; article: RefObject<HTMLElement | null> }) {
  const headings = useMemo(() => blocks.filter(block => block.kind === 'heading'), [blocks]);
  const tasks = useMemo(() => tasksInBlocks(blocks), [blocks]);
  const pending = tasks.filter(task => !task.done).length;
  const jump = useRef<HTMLElement | null>(null);
  if (headings.length < 2 && !tasks.length) return null;
  function reveal(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  return <nav className="note-guide" aria-label="In this note">
    {headings.length >= 2 && <Popover.Root>
      <Popover.Trigger type="button" className="note-outline-trigger">
        <ListTree size={16} aria-hidden="true"/>Outline<ChevronDown size={14} aria-hidden="true"/>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="note-outline" align="start" sideOffset={5} collisionPadding={10}
          aria-label="Note outline" onCloseAutoFocus={event => {
            if (!jump.current) return;
            event.preventDefault();
            reveal(jump.current);
            jump.current = null;
          }}>
          {headings.map((heading, index) => <Popover.Close type="button" key={index}
            style={{ paddingLeft: 10 + (heading.level - 1) * 10 }}
            onClick={() => { jump.current = article.current?.querySelectorAll<HTMLElement>(':scope > [data-level]')[index] ?? null; }}>
            <small>{index + 1}</small>{titleText(inlineTokens(heading.text)) || 'Untitled section'}
          </Popover.Close>)}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>}
    {!!tasks.length && <button type="button" className="note-progress" disabled={!pending}
      title={pending ? 'Jump to the first unfinished task' : 'All tasks complete'}
      onClick={() => reveal(article.current?.querySelector<HTMLInputElement>('.notes-reader-task-line input:not(:checked)') ?? null)}>
      <progress aria-hidden="true" max={tasks.length} value={tasks.length - pending}/>
      {tasks.length - pending}/{tasks.length} done
      {pending ? <><span>Next task</span><ArrowRight size={14} aria-hidden="true"/></> : <Check size={15} aria-hidden="true"/>}
    </button>}
  </nav>;
}

export function Reader({ note, data, onSelect, onTag, onBody }: Props) {
  const blocks = useMemo(() => parseNote(note.body), [note.body]);
  const links = useMemo(() => new Map(note.links.map(link => [link.alias, link])), [note.links]);
  const context = { body: note.body, links, data, onSelect, onTag, onBody };
  const article = useRef<HTMLElement>(null);
  return <>
    <ReadingGuide key={note.id} blocks={blocks} article={article}/>
    <article ref={article} className="notes-reader" aria-label="Note preview">
      {blocks.length ? <Blocks blocks={blocks} context={context}/> :
        <div className="notes-reader-empty"><p>This note is empty.</p><small>Write in the editor to see headings, tasks, source references and tags here.</small></div>}
    </article>
  </>;
}
