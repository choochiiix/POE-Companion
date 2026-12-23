import { openTool } from '../tools';
import type { CardRef, Diagram } from './types';
import { validateBoard } from './storage';

let incoming: CardRef | undefined;
let incomingDiagram: { diagram: Diagram; title: string } | undefined;
export function sendToCanvas(card: CardRef) {
  incomingDiagram = undefined;
  incoming = card;
  openTool('canvas');
}
export function takeCard() {
  const card = incoming;
  incoming = undefined;
  return card;
}
/** Stage a complete, validated diagram for a new board. Existing boards are
 * never mutated by the sender; Canvas owns explicit creation and persistence. */
export function sendDiagram(diagram: Diagram, title: string) {
  const board = validateBoard({ id: 'incoming-note-map', title, nodes: diagram.nodes, edges: diagram.edges });
  incoming = undefined;
  incomingDiagram = { diagram: { nodes: board.nodes, edges: board.edges }, title: board.title };
  openTool('canvas');
}

export function takeDiagram() {
  const request = incomingDiagram;
  incomingDiagram = undefined;
  return request;
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  if (location.hash !== '#canvas') { incoming = undefined; incomingDiagram = undefined; }
});
