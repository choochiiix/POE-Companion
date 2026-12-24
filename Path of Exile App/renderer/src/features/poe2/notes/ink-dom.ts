import type { InkSelection } from './ink-model.ts';

const sentinel = '\u200b';

function serializeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  if (node.nodeType === Node.ELEMENT_NODE) {
    const element = node as HTMLElement;
    if (element.dataset.inkRef !== undefined) return element.dataset.inkRaw ?? '';
    if (element.dataset.inkAnchor !== undefined) return (element.textContent ?? '').replace(sentinel, '');
    if (element.tagName === 'BR') return '\n';
    // Defensive fallback for browser-generated plain blocks. HTML and attributes
    // are never stored, and paste/drop are handled as plain text.
    if (element.tagName === 'DIV' || element.tagName === 'P') return serializeChildren(element) + '\n';
  }
  return serializeChildren(node);
}
function serializeChildren(node: Node) {
  return Array.from(node.childNodes).map(serializeNode).join('');
}

export function readInk(editor: HTMLElement) {
  return serializeChildren(editor);
}

function offsetFromBoundary(editor: HTMLElement, node: Node, offset: number): number | undefined {
  if (node !== editor && !editor.contains(node)) return undefined;
  try {
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.setEnd(node, offset);
    return serializeChildren(range.cloneContents()).length;
  } catch { return undefined; }
}

export function selectionFromInk(editor: HTMLElement): InkSelection | undefined {
  const selection = window.getSelection();
  if (!selection?.anchorNode || !selection.focusNode) return undefined;
  const anchor = offsetFromBoundary(editor, selection.anchorNode, selection.anchorOffset);
  const focus = offsetFromBoundary(editor, selection.focusNode, selection.focusOffset);
  if (anchor === undefined || focus === undefined) return undefined;
  return { start: Math.min(anchor, focus), end: Math.max(anchor, focus), backward: anchor > focus };
}

export function rangeFromInk(editor: HTMLElement, range: StaticRange): InkSelection | undefined {
  const start = offsetFromBoundary(editor, range.startContainer, range.startOffset);
  const end = offsetFromBoundary(editor, range.endContainer, range.endOffset);
  return start === undefined || end === undefined ? undefined : { start, end };
}

function locate(editor: HTMLElement, offset: number): { node: Node; offset: number } {
  const parts = [...editor.querySelectorAll<HTMLElement>('[data-ink-part]')];
  const anchor = parts.find(part => part.dataset.inkAnchor !== undefined && Number(part.dataset.inkStart) === offset);
  if (anchor?.firstChild?.nodeType === Node.TEXT_NODE) return { node: anchor.firstChild, offset: 1 };
  for (const part of parts) {
    if (part.dataset.inkRef !== undefined) continue;
    const start = Number(part.dataset.inkStart), end = Number(part.dataset.inkEnd);
    if (offset < start || offset > end) continue;
    const text = part.firstChild;
    if (text?.nodeType === Node.TEXT_NODE) return { node: text, offset: part.dataset.inkAnchor !== undefined ? 1 : Math.min(text.nodeValue?.length ?? 0, offset - start) };
    return { node: part, offset: 0 };
  }
  // Raw positions inside a hidden token can only arise from an external update.
  const nearest = parts.find(part => part.dataset.inkRef === undefined && Number(part.dataset.inkStart) >= offset) ?? parts.at(-1);
  if (nearest?.firstChild?.nodeType === Node.TEXT_NODE) return { node: nearest.firstChild, offset: 0 };
  return { node: editor, offset: editor.childNodes.length };
}

export function placeInkSelection(editor: HTMLElement, selection: InkSelection) {
  const anchor = locate(editor, selection.backward ? selection.end : selection.start);
  const focus = locate(editor, selection.backward ? selection.start : selection.end);
  const dom = window.getSelection();
  if (!dom) return;
  try {
    dom.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    dom.removeAllRanges();
    dom.addRange(range);
  }
}

export function keepInkCaretVisible(editor: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  if (!rect.height && !rect.width) return;
  const bounds = editor.getBoundingClientRect();
  if (rect.bottom > bounds.bottom - 8) editor.scrollTop += rect.bottom - bounds.bottom + 12;
  else if (rect.top < bounds.top + 8) editor.scrollTop -= bounds.top - rect.top + 12;
}
