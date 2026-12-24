import type { Kind } from '../canvas/types';
export const noteKinds = ['skill','support','unique','base','passive','mechanic','build','note','currency','term','tag'] as const;
export type NoteKind = Kind | 'currency' | 'term' | 'tag';
export type NoteLink = { kind: NoteKind; sourceId: string; title: string; alias: string };
export type LinkChoice = Omit<NoteLink, 'alias'>;
export type Note = {
  id: string; title: string; body: string; links: NoteLink[];
  created: number; updated: number; starred: boolean; buildId?: string;
};
export type Notebook = { notes: Note[]; activeId: string };
export const maxNotes = 300;
export const maxBody = 60000;
export const maxLinks = 400;
export const maxTitle = 160;
export const maxAlias = 160;
// The editor shows readable [[aliases]]. Actual catalog IDs and kinds are stored in links.
