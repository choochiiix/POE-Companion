import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtSign, Bold, Hash, Heading2, Italic, ListTodo, Quote } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import type { Sources } from '../canvas/types';
import { addReference, triggerAt } from './indexing';
import { Picker } from './Picker';
import { maxBody, type Note, type LinkChoice } from './types';

function anchor(field: HTMLTextAreaElement) {
  const rect = field.getBoundingClientRect();
  const style = getComputedStyle(field);
  const measure = document.createElement('div');
  for (const key of ['font','line-height','word-spacing','letter-spacing','white-space','padding','tab-size','overflow-wrap','word-break']) {
    measure.style.setProperty(key, style.getPropertyValue(key));
  }
  Object.assign(measure.style, { position:'fixed', top:'0', left:'0', visibility:'hidden',
    boxSizing:'border-box', width:field.clientWidth + 'px', overflow:'hidden' });
  const marker = document.createElement('span');
  marker.textContent = field.value.slice(field.selectionEnd, field.selectionEnd + 1) || '.';
  measure.textContent = field.value.slice(0, field.selectionEnd);
  measure.appendChild(marker);
  document.body.appendChild(measure);
  const x = rect.left + marker.offsetLeft;
  const y = rect.top + marker.offsetTop - field.scrollTop;
  measure.remove();
  const height = Number.parseFloat(style.lineHeight) || 22;
  const width = Math.min(438, innerWidth - 16);
  const left = Math.max(8, Math.min(innerWidth - width - 8, x - 20));
  return y > innerHeight * .54 ? { left, width, bottom: innerHeight - y + 5, maxHeight: y - 15 }
    : { left, width, top: y + height + 4, maxHeight: innerHeight - y - height - 14 };
}
type Trigger = NonNullable<ReturnType<typeof triggerAt>> & { end: number; pos: ReturnType<typeof anchor> };
type Props = { note: Note; data: Sources; notes: Note[]; active: boolean; onChange: (note: Note) => void };
const actions = [
  ['Link a source or note (@)', AtSign, '@', ''], ['Tag (#)', Hash, '#', ''],
  ['Heading', Heading2, '## ', ''], ['Bold (Ctrl+B)', Bold, '**', '**'],
  ['Italic (Ctrl+I)', Italic, '*', '*'], ['Checklist', ListTodo, '- [ ] ', ''], ['Quote', Quote, '> ', ''],
] as const;

export function SourceEditor({ note, data, notes, onChange, active }: Props) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const [trigger, popup] = useState<Trigger>();
  const [issue, warn] = useState('');
  useEffect(() => { if (!active) popup(undefined); }, [active]);
  const caret = (from: number, to = from, detect = false) => requestAnimationFrame(() => {
    const field = editor.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(from, to);
    if (detect) suggest(field);
  });
  function suggest(field: HTMLTextAreaElement) {
    const end = field.selectionEnd;
    const hit = field.selectionStart === end && triggerAt(field.value, end);
    popup(hit ? { ...hit, end, pos: anchor(field) } : undefined);
  }
  function apply(prefix: string, suffix: string) {
    const field = editor.current;
    if (!field) return;
    const { selectionStart: from, selectionEnd: to, value } = field;
    const mention = prefix === '@' || prefix === '#';
    if (mention && from > 0 && /[\p{L}\p{N}_]/u.test(value[from - 1])) prefix = ' ' + prefix;
    if (!mention && !suffix && from && value[from-1] !== '\n') prefix = '\n' + prefix;
    const body = value.slice(0, from) + prefix + value.slice(from, to) + suffix + value.slice(to);
    if (body.length > maxBody) return warn('This edit exceeds the note limit.');
    onChange({ ...note, body });
    caret((mention ? to : from) + prefix.length, to + prefix.length, mention);
  }
  function choose(choice: LinkChoice) {
    if (!trigger) return;
    try {
      const result = addReference(note, choice, trigger.start, trigger.end);
      onChange(result.note);
      caret(result.caret);
      warn('');
    } catch (error) { warn(String(error)); }
    popup(undefined);
  }
  return <div className="note-source-editor">
    <div className="note-format" role="toolbar" aria-label="Note formatting">
      {actions.map(([label, Icon, prefix, suffix]) => <Button key={label} variant="ghost" size="icon-sm"
        aria-label={label} title={label} onMouseDown={event => event.preventDefault()}
        onClick={() => apply(prefix, suffix)}><Icon size={15}/></Button>)}
      <small>Markdown</small>
    </div>
    <textarea aria-label="Note source" ref={editor} spellCheck={false} maxLength={maxBody}
      placeholder={'Type [[ to link a note or @ for a game reference.\nUse # for tags and - [ ] for a task.'}
      value={note.body} onChange={event => {
        onChange({ ...note, body: event.target.value });
        warn('');
        if (!(event.nativeEvent as InputEvent).isComposing) suggest(event.target);
      }} onCompositionEnd={event => suggest(event.currentTarget)}
      onClick={() => popup(undefined)} onScroll={() => popup(undefined)} onBlur={() => popup(undefined)}
      onKeyDown={e => {
        if ((e.ctrlKey || e.metaKey) && ['b','i'].includes(e.key.toLowerCase())) {
          e.preventDefault();
          const value = e.key.toLowerCase() === 'b' ? '**' : '*';
          apply(value, value);
        }
        if (['ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Escape'].includes(e.key)) popup(undefined);
        if (e.key === 'Enter' && !trigger && !e.shiftKey && !e.nativeEvent.isComposing) {
          const field = e.currentTarget;
          const prefix = field.value.slice(0,field.selectionStart).split('\n').pop() ?? '';
          const match = /^(\s*[-*] )(?:\[([ xX])\] )?(.+)$/.exec(prefix);
          if (match && field.selectionStart === field.selectionEnd) {
            e.preventDefault();
            apply(match[1] + (match[2] ? '[ ] ' : ''), '');
          }
        }
      }}/>
    {issue && <p role="alert">{issue}</p>}
    {active && trigger && createPortal(<div className="note-picker-anchor" style={trigger.pos}>
      <Picker data={data} notes={notes} query={trigger.query} tagsOnly={trigger.tagsOnly} notesOnly={note.body.slice(trigger.start,trigger.start+2) === '[['}
        onChoose={choose} onClose={() => popup(undefined)}/>
    </div>, document.body)}
  </div>;
}
