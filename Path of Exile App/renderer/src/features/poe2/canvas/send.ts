import { openTool } from '../tools';
import type { CardRef } from './types';

let incoming: CardRef | undefined;
export function sendToCanvas(card: CardRef) {
  incoming = card;
  openTool('canvas');
}
export function takeCard() {
  const card = incoming;
  incoming = undefined;
  return card;
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  if (location.hash !== '#canvas') incoming = undefined;
});
