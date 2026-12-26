import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Gem, ListChecks, Redo2, Undo2 } from '@/components/ui/icons';
import type { Sources } from '../canvas/types';
import { InlineRef } from './InlineRef';
import { Picker } from './Picker';
import { addReference } from './indexing';
import type { LinkChoice, Note, NoteLink } from './types';
import { atomicRange, clampSelection, deleteRange, inkParts, insertText, lineMarker, pickerAt, sameContent, validBody,
  type InkContent, type InkPicker, type InkRevision, type InkSelection } from './ink-model';
import { keepInkCaretVisible, placeInkSelection, rangeFromInk, readInk, selectionFromInk } from './ink-dom';
import './ink-editor.css';

type Props = {
  note: Note;
  data: Sources;
  notes?: Note[];
  onChange: (note: Note) => void;
  onSelect: (link: NoteLink) => void;
  onDone: () => void;
};
const historyLimit = 60;
const contentOf = (note: Note): InkContent => ({ body: note.body, links: note.links });
const atEnd = (body: string): InkSelection => ({ start: body.length, end: body.length });

/** The DOM shows atomic references, while all ordinary edits operate on the raw
 * UTF-16 Markdown source. Browser HTML never becomes saved note content. */
export function InkEditor({ note, data, notes = [note], onChange, onSelect, onDone }: Props) {
  const hintId = useId();
  const [content, setContent] = useState<InkContent>(() => contentOf(note));
  const contentRef = useRef(content);
  const noteRef = useRef(note);
  noteRef.current = note;
  const activeId = useRef(note.id);
  const editor = useRef<HTMLDivElement>(null);
  const inkRoot = useRef<HTMLElement>(null);
  const lastSelection = useRef<InkSelection>(atEnd(note.body));
  const pendingSelection = useRef<{ content: InkContent; selection: InkSelection; focus: boolean }>(undefined);
  const composition = useRef(false);
  const deferredExternal = useRef<Note>(undefined);
  const undo = useRef<InkRevision[]>([]);
  const redo = useRef<InkRevision[]>([]);
  const lastGroup = useRef<{ kind: string; time: number; caret: number }>(undefined);
  const [revision, setRevision] = useState(0);
  const [picker, setPicker] = useState<InkPicker>();
  const [pickerAnchor, setPickerAnchor] = useState({ left: 10, top: 48, above: false });
  const manualPicker = useRef<{ start: number; tagsOnly: boolean }>(undefined);
  const [message, setMessage] = useState('');
  const [composing, setComposing] = useState(false);
  const currentNote = (): Note => ({ ...noteRef.current, ...contentRef.current });

  function liveSelection() {
    if (editor.current) {
      const selection = selectionFromInk(editor.current);
      if (selection) lastSelection.current = selection;
    }
    return clampSelection(lastSelection.current, contentRef.current.body.length);
  }

  function queueSelection(next: InkContent, selection: InkSelection, focus = true) {
    const clamped = clampSelection(selection, next.body.length);
    lastSelection.current = clamped;
    pendingSelection.current = { content: next, selection: clamped, focus };
  }

  function closePicker() {
    manualPicker.current = undefined;
    setPicker(undefined);
  }

  function updatePicker(next: InkContent, selection: InkSelection) {
    if (composition.current) return;
    const manual = manualPicker.current;
    if (manual && selection.start === selection.end && selection.start >= manual.start) {
      const query = next.body.slice(manual.start, selection.end);
      if (query.length <= 160 && !/[\r\n]/.test(query) && (!manual.tagsOnly || /^[\p{L}\p{N}_-]*$/u.test(query))) {
        setPicker({ ...manual, end: selection.end, query });
        return;
      }
    }
    manualPicker.current = undefined;
    setPicker(pickerAt(next.body, selection));
  }
  function publish(next: InkContent, selection: InkSelection, options: {
    record?: boolean; group?: string; before?: InkSelection; remount?: boolean; picker?: boolean;
  } = {}) {
    if (activeId.current !== noteRef.current.id) return false;
    const problem = validBody(next.body);
    if (problem) {
      setMessage(problem);
      if (options.remount) {
        queueSelection(contentRef.current, selection);
        setRevision(value => value + 1);
      }
      return false;
    }
    const previous = contentRef.current;
    if (sameContent(previous, next)) {
      queueSelection(previous, selection);
      if (options.remount) setRevision(value => value + 1);
      else if (editor.current) { placeInkSelection(editor.current, selection); pendingSelection.current = undefined; }
      if (options.picker !== false) updatePicker(previous, selection);
      return true;
    }
    try {
      onChange({ ...noteRef.current, ...next });
    } catch (error) {
      setMessage(String(error));
      if (options.remount) {
        queueSelection(previous, selection);
        setRevision(value => value + 1);
      }
      return false;
    }
    const before = options.before ?? lastSelection.current;
    if (options.record !== false) {
      const now = Date.now(), group = lastGroup.current;
      const coalesce = options.group && group?.kind === options.group && now - group.time <= 850 &&
        before.start === before.end && group.caret === before.start;
      if (!coalesce) undo.current = [...undo.current.slice(-(historyLimit - 1)), { ...previous, selection: before }];
      redo.current = [];
      lastGroup.current = options.group ? { kind: options.group, time: now, caret: selection.end } : undefined;
    }
    contentRef.current = next;
    queueSelection(next, selection);
    setContent(next);
    if (options.remount) setRevision(value => value + 1);
    setMessage('');
    if (options.picker !== false) updatePicker(next, selection);
    else closePicker();
    return true;
  }

  function syncExternal(incoming: Note) {
    const oldId = activeId.current;
    const next = contentOf(incoming);
    activeId.current = incoming.id;
    contentRef.current = next;
    undo.current = []; redo.current = []; lastGroup.current = undefined;
    const focused = !!editor.current?.contains(document.activeElement);
    queueSelection(next, oldId === incoming.id ? lastSelection.current : atEnd(next.body), focused);
    setContent(next);
    setRevision(value => value + 1);
    closePicker();
    setMessage('');
  }

  useLayoutEffect(() => {
    const incoming = contentOf(note);
    if (activeId.current === note.id && sameContent(incoming, contentRef.current)) return;
    if (composition.current) { deferredExternal.current = note; return; }
    syncExternal(note);
  }, [note.id, note.body, note.links]);

  useLayoutEffect(() => {
    const pending = pendingSelection.current;
    if (!editor.current || !pending || !sameContent(content, pending.content)) return;
    pendingSelection.current = undefined;
    if (pending.focus) {
      editor.current.focus({ preventScroll: true });
      placeInkSelection(editor.current, pending.selection);
      keepInkCaretVisible(editor.current);
    }
  }, [content, revision]);


  useLayoutEffect(() => {
    if (!picker || !inkRoot.current || !editor.current) return;
    function position() {
      const root = inkRoot.current, area = editor.current, selection = window.getSelection();
      if (!root || !area || !selection?.rangeCount || !area.contains(selection.focusNode)) return;
      const caret = selection.getRangeAt(0).cloneRange();
      caret.collapse(selectionFromInk(area)?.backward === true);
      const rect = caret.getBoundingClientRect();
      const rootRect = root.getBoundingClientRect();
      if (!rect.height && !rect.width) return;
      const width = Math.min(430, rootRect.width - 20);
      setPickerAnchor({
        left: Math.max(10, Math.min(rootRect.width - width - 10, rect.left - rootRect.left)),
        top: (window.innerHeight - rect.bottom < 285 ? rect.top - 6 : rect.bottom + 6) - rootRect.top,
        above: window.innerHeight - rect.bottom < 285,
      });
    }
    position();
    editor.current.addEventListener('scroll', position, { passive: true });
    window.addEventListener('resize', position);
    return () => {
      editor.current?.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
    };
  }, [picker, content, revision]);
  function edit(text: string, group?: string, selection = liveSelection()) {
    const range = atomicRange(currentNote(), selection);
    const changed = insertText(contentRef.current.body, range, text);
    publish({ body: changed.body, links: contentRef.current.links }, changed.selection, { before: range, group });
  }

  function history(direction: 'undo' | 'redo') {
    if (composition.current) return;
    const from = direction === 'undo' ? undo : redo;
    const to = direction === 'undo' ? redo : undo;
    const previous = from.current.at(-1);
    if (!previous) return;
    const current = { ...contentRef.current, selection: liveSelection() };
    const { selection, ...next } = previous;
    lastGroup.current = undefined;
    if (publish(next, selection, { record: false, picker: false })) {
      from.current = from.current.slice(0, -1);
      to.current = [...to.current.slice(-(historyLimit - 1)), current];
    }
  }

  function choose(choice: LinkChoice) {
    if (!picker || composition.current) return;
    try {
      const { note: next, caret } = addReference(currentNote(), choice, picker.start, picker.end);
      publish(contentOf(next), { start: caret, end: caret }, { before: liveSelection(), picker: false });
    } catch (error) { setMessage(String(error)); }
  }

  function openPicker(tagsOnly: boolean) {
    if (composition.current || !editor.current) return;
    const range = atomicRange(currentNote(), liveSelection());
    editor.current.focus({ preventScroll: true });
    placeInkSelection(editor.current, range);
    lastGroup.current = undefined;
    manualPicker.current = { start: range.start, tagsOnly };
    setPicker({ ...range, query: '', tagsOnly });
  }

  function marker(prefix: '## ' | '- [ ] ') {
    if (composition.current) return;
    const before = liveSelection();
    const changed = lineMarker(contentRef.current.body, before, prefix);
    publish({ ...contentRef.current, body: changed.body }, changed.selection, { before, picker: false });
  }

  function beforeInput(event: InputEvent) {
    if (event.isComposing || composition.current || event.inputType === 'insertCompositionText' || event.inputType === 'insertFromComposition') return;
    const type = event.inputType;
    if (type === 'historyUndo' || type === 'historyRedo') {
      event.preventDefault(); history(type === 'historyUndo' ? 'undo' : 'redo'); return;
    }
    if (type === 'insertParagraph' || type === 'insertLineBreak') {
      event.preventDefault(); edit('\n'); return;
    }
    if (type === 'insertText' || type === 'insertReplacementText') {
      if (event.data === null) return;
      event.preventDefault();
      const range = editor.current && event.getTargetRanges?.()[0] ? rangeFromInk(editor.current, event.getTargetRanges()[0]) : undefined;
      edit(event.data, type === 'insertText' ? 'typing' : undefined, range ?? liveSelection());
      return;
    }
    if (type.startsWith('delete')) {
      event.preventDefault();
      const selection = liveSelection();
      const native = editor.current && event.getTargetRanges?.()[0] ? rangeFromInk(editor.current, event.getTargetRanges()[0]) : undefined;
      const range = native && native.start !== native.end ? atomicRange(currentNote(), native) : deleteRange(currentNote(), selection, type);
      const changed = insertText(contentRef.current.body, range, '');
      publish({ ...contentRef.current, body: changed.body }, changed.selection, { before: selection,
        group: type === 'deleteContentBackward' || type === 'deleteContentForward' ? type : undefined });
      return;
    }
    // Native formatting, HTML clipboard and dragging cannot write markup into an Ink note.
    if (type.startsWith('format') || type === 'insertFromPaste' || type === 'insertFromDrop' || type === 'insertFromYank') {
      event.preventDefault(); return;
    }
    if (type.startsWith('insert') && typeof event.data === 'string') {
      event.preventDefault(); edit(event.data);
    }
  }
  const beforeInputRef = useRef(beforeInput);
  beforeInputRef.current = beforeInput;
  useEffect(() => {
    const element = editor.current;
    if (!element) return;
    const handler = (event: Event) => beforeInputRef.current(event as InputEvent);
    element.addEventListener('beforeinput', handler);
    return () => element.removeEventListener('beforeinput', handler);
  }, []);

  function nativeInput() {
    if (composition.current || !editor.current) return;
    const body = readInk(editor.current);
    if (body === contentRef.current.body) return;
    const selection = selectionFromInk(editor.current) ?? atEnd(body);
    publish({ ...contentRef.current, body }, selection, { before: lastSelection.current, remount: true });
  }

  function finishComposition() {
    composition.current = false;
    setComposing(false);
    if (deferredExternal.current) {
      const incoming = deferredExternal.current;
      deferredExternal.current = undefined;
      syncExternal(incoming);
      setMessage('The note changed externally during composition. The latest note source is shown.');
      return;
    }
    // Chromium can deliver the final composition input immediately after compositionend.
    queueMicrotask(() => { if (!composition.current) nativeInput(); });
  }

  function copy(event: ClipboardEvent<HTMLDivElement>, cut = false) {
    if (composition.current) return;
    let range = liveSelection();
    if (range.start === range.end) return;
    range = atomicRange(currentNote(), range);
    event.preventDefault();
    event.clipboardData.setData('text/plain', contentRef.current.body.slice(range.start, range.end));
    if (cut) edit('', undefined, range);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || composition.current) return;
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault(); history(key === 'y' || event.shiftKey ? 'redo' : 'undo');
      } else if (key === 'enter') {
        event.preventDefault(); closePicker(); onDone();
      } else if (key === 'b' || key === 'i' || key === 'u') event.preventDefault();
    }
    if (event.key === 'Escape') closePicker();
  }

  function refreshSelection() {
    if (composition.current) return;
    updatePicker(contentRef.current, liveSelection());
  }
  const keepFocus = (event: MouseEvent<HTMLButtonElement>) => event.preventDefault();
  const parts = inkParts({ ...note, ...content });

  return <section className="notes-ink" ref={inkRoot} aria-label="Ink rich source editor">
    <div className="notes-ink-toolbar" role="group" aria-label="Ink editing tools">
      <Button size="sm" variant="outline" onMouseDown={keepFocus} onClick={() => openPicker(false)}><Gem aria-hidden="true" size={14}/>Reference</Button>
      <Button size="sm" variant="outline" onMouseDown={keepFocus} onClick={() => openPicker(true)}># Tag</Button>
      <Button size="sm" variant="ghost" onMouseDown={keepFocus} onClick={() => marker('## ')}>Heading</Button>
      <Button size="sm" variant="ghost" onMouseDown={keepFocus} onClick={() => marker('- [ ] ')}><ListChecks aria-hidden="true" size={14}/>Task</Button>
      <span className="notes-ink-toolbar-spacer"/>
      <Button size="sm" variant="ghost" aria-label="Undo Ink edit" disabled={!undo.current.length || composing} onMouseDown={keepFocus} onClick={() => history('undo')}><Undo2 size={15} aria-hidden="true"/></Button>
      <Button size="sm" variant="ghost" aria-label="Redo Ink edit" disabled={!redo.current.length || composing} onMouseDown={keepFocus} onClick={() => history('redo')}><Redo2 size={15} aria-hidden="true"/></Button>
      <Button size="sm" variant="secondary" onMouseDown={keepFocus} onClick={() => { closePicker(); onDone(); }}><Check size={14} aria-hidden="true"/>Preview</Button>
    </div>
    <div className="notes-ink-editor" ref={editor} contentEditable suppressContentEditableWarning
      role="textbox" aria-multiline="true" aria-label="Ink note body" aria-describedby={hintId}
      data-empty={content.body.length === 0} spellCheck={false}
      onInput={nativeInput} onKeyDown={keyDown} onKeyUp={event => { if (event.key !== 'Escape' && (!['Enter','ArrowUp','ArrowDown'].includes(event.key) || !picker)) refreshSelection(); }}
      onMouseUp={refreshSelection}
      onCompositionStart={() => { composition.current = true; setComposing(true); closePicker(); }}
      onCompositionEnd={finishComposition}
      onPaste={event => { event.preventDefault(); const text = event.clipboardData.getData('text/plain'); if (!composition.current && text) edit(text); }}
      onDrop={event => event.preventDefault()}
      onCopy={event => copy(event)} onCut={event => copy(event, true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { closePicker(); lastGroup.current = undefined; } }}>
      <span key={revision} className="notes-ink-rendered">
        {parts.map(part => part.link ? <span key={part.key} data-ink-part="" data-ink-ref="" data-ink-raw={part.text}
          data-ink-start={part.start} data-ink-end={part.end} contentEditable={false} className="notes-ink-chip">
          <InlineRef link={part.link} data={data} onSelect={link => { closePicker(); onSelect(link); }}/>
        </span> : <span key={part.key} data-ink-part="" data-ink-start={part.start} data-ink-end={part.end}
          data-ink-anchor={part.text ? undefined : ''}>{part.text || '\u200b'}</span>)}
      </span>
    </div>
    {picker && !composing && <div className="notes-ink-picker" data-above={pickerAnchor.above} style={{left:pickerAnchor.left,top:pickerAnchor.top}}><Picker data={data} notes={notes} query={picker.query} tagsOnly={picker.tagsOnly} notesOnly={contentRef.current.body.slice(picker.start,picker.start+2) === '[['}
      onChoose={choose} onClose={closePicker}/></div>}
    <footer className="notes-ink-footer"><small id={hintId}>Markdown stays in the note source. Type [[, @, or # to add links.</small>
      <small>Ctrl/⌘+Enter to preview</small>
      <small>{content.body.length.toLocaleString()} characters</small></footer>
    {message && <p className="notes-ink-message" role="status">{message}</p>}
  </section>;
}
