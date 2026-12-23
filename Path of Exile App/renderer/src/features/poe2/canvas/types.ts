import type { Poe2ReferenceData } from '../theory-data';

export const kinds = ['skill', 'support', 'unique', 'base', 'passive', 'mechanic', 'build', 'note'] as const;
export type Kind = typeof kinds[number];
/** Source IDs refer to the bundled catalog (or a local Lab entry). Never serialize the catalog or a save. */
export type CardRef = { kind: Kind; sourceId: string; title: string; note?: string };
export type BoardNode = CardRef & { id: string; x: number; y: number };
export type BoardEdge = { from: string; to: string; label?: string };
export type Diagram = { nodes: BoardNode[]; edges: BoardEdge[] };
export type Board = Diagram & { id: string; title: string };
export type Sources = Poe2ReferenceData;
export type Viewport = { x: number; y: number; zoom: number };
export const cardWidth = 208;
export const cardHeight = 98;
export const maxCards = 80;
export const maxEdges = 160;
export const maxBoards = 16;
