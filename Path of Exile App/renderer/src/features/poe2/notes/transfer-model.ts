import { validateNotebook, validateNote } from './storage.ts';
import { maxBody, maxNotes, maxTitle, type Note, type Notebook } from './types.ts';

export function outgoingNotes(notes: Note[], activeId: string) {
  const active = notes.find((note) => note.id === activeId);
  if (!active) return [];
  const linked = new Set(active.links.filter((link) => link.kind === 'note').map((link) => link.sourceId));
  return notes.filter((note) => note.id !== activeId && linked.has(note.id));
}

export function exportSelection(notes: Note[], activeId: string, scope: 'active' | 'all', chosen: string[], referenceAliases?: string[]): Notebook {
  const notebook = validateNotebook(notes, activeId);
  if (scope === 'all') return notebook;
  const active = notebook.notes.find((note) => note.id === activeId);
  if (!active) throw Error('Choose an active note.');
  const allowed = new Set(outgoingNotes(notebook.notes, activeId).map((note) => note.id));
  const selected = new Set(chosen.filter((id) => allowed.has(id)));
  const activeCopy = referenceAliases === undefined ? active : {
    ...active, links: active.links.filter((link) => referenceAliases.includes(link.alias)),
  };
  return validateNotebook([activeCopy, ...notebook.notes.filter((note) => selected.has(note.id))], activeId);
}

function markdownCode(value: string) {
  const longest = Math.max(0, ...(value.match(/`+/g) ?? []).map((part) => part.length));
  const fence = '`'.repeat(longest + 1);
  return fence + (value.startsWith('`') || value.endsWith('`') ? ' ' + value + ' ' : value) + fence;
}

function markdownLabel(value: string) {
  return value.replace(/[\\`*_[\]<>#]/g, '\\$&');
}

export function notebookMarkdown(notebook: Notebook) {
  return notebook.notes.map((note) => {
    const key = [
      '- Note ID: ' + markdownCode(note.id),
      ...(note.buildId ? ['- Build ID: ' + markdownCode(note.buildId)] : []),
      ...note.links.map((link) => '- ' + markdownCode('[[' + link.alias + ']]') + ' · ' +
        markdownLabel(link.kind) + ' · ' + markdownLabel(link.title) + ' · ' + markdownCode(link.sourceId)),
    ];
    return '# ' + markdownLabel(note.title) + '\n\n' + note.body + '\n\n## Source key\n' + key.join('\n');
  }).join('\n\n---\n\n');
}

export type PreparedImport = {
  incoming: Notebook;
  internalLinks: number;
  externalNoteLinks: number;
  sourceLinks: number;
  linkedBuilds: number;
};

export function importCopies(incoming: Notebook, existing: Note[], makeId: () => string = () => crypto.randomUUID()): PreparedImport {
  const checked = validateNotebook(incoming.notes, incoming.activeId);
  if (!checked.notes.length) throw Error('The imported notebook contains no notes.');
  if (existing.length + checked.notes.length > maxNotes) throw Error('Import would exceed the ' + maxNotes + '-note notebook limit.');
  const ids = new Set([
    ...existing.map((note) => note.id), ...checked.notes.map((note) => note.id),
    ...[...existing, ...checked.notes].flatMap((note) => note.links.filter((link) => link.kind === 'note').map((link) => link.sourceId)),
  ]);
  const remap = new Map<string, string>();
  for (const note of checked.notes) {
    let id = '';
    for (let attempt = 0; attempt < 16 && (!id || ids.has(id)); attempt++) id = makeId();
    if (!id || ids.has(id)) throw Error('Could not assign a new note identity.');
    ids.add(id);
    remap.set(note.id, id);
  }
  let internalLinks = 0, externalNoteLinks = 0, sourceLinks = 0, linkedBuilds = 0;
  const notes = checked.notes.map((note) => {
    if (note.buildId) linkedBuilds++;
    return {
      ...note, id: remap.get(note.id)!,
      links: note.links.map((link) => {
        if (link.kind === 'note') {
          const mapped = remap.get(link.sourceId);
          if (mapped) { internalLinks++; return { ...link, sourceId: mapped }; }
          externalNoteLinks++;
        } else sourceLinks++;
        return { ...link };
      }),
    };
  });
  const activeId = remap.get(checked.activeId)!;
  const prepared = validateNotebook(notes, activeId);
  validateNotebook([...existing, ...prepared.notes], activeId);
  return { incoming: prepared, internalLinks, externalNoteLinks, sourceLinks, linkedBuilds };
}

export function plainMarkdown(raw: string, makeId: () => string = () => crypto.randomUUID(), now = Date.now()): Notebook {
  if (!raw.trim()) throw Error('Paste Markdown or plain text first.');
  if (raw.length > maxBody) throw Error('Plain text exceeds the ' + maxBody + '-character note limit.');
  const heading = raw.match(/^#\s+([^\r\n]+)$/m)?.[1].trim();
  const title = heading && heading.length <= maxTitle ? heading : 'Imported Markdown';
  const note = validateNote({ id: makeId(), title, body: raw, links: [], created: now, updated: now, starred: false });
  return { notes: [note], activeId: note.id };
}
