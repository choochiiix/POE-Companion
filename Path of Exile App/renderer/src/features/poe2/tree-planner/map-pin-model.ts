export const pinColors = {
  mint: '#79d4be', gold: '#eac478', blue: '#79bfff',
  violet: '#c6a2f6', rose: '#f29eab', slate: '#c2cbd4',
} as const;
export type PinColor = keyof typeof pinColors;
export type PinFolder = { id: string; name: string; color: PinColor };
export type TreePin = { nodeId: string; title: string; note: string; folderId: string; color?: PinColor };
export type PinCollection = { folders: PinFolder[]; pins: TreePin[] };
export const maxPinFolders = 12;
export const maxTreePins = 100;
export const pinTitleLimit = 70;
export const pinNoteLimit = 180;
export const defaultPinFolder: PinFolder = { id: 'general', name: 'General', color: 'mint' };
export const emptyPins: PinCollection = { folders: [defaultPinFolder], pins: [] };
const idPattern = /^[\w-]{1,80}$/;
const validColor = (color: unknown): color is PinColor => typeof color === 'string' && Object.hasOwn(pinColors, color);
const validText = (text: unknown, max: number, required: boolean): text is string =>
  typeof text === 'string' && text.length <= max && (!required || !!text.trim()) && !/[\u0000-\u001f\u007f-\u009f]/u.test(text);

export function parsePins(raw: string | null): PinCollection {
  if (raw === null) return emptyPins;
  if (!raw || raw.length > 90_000) throw new Error('Unreadable map pins.');
  try {
    const parsed = JSON.parse(raw) as { folders?: unknown; pins?: unknown };
    if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.pins) ||
        parsed.folders.length > maxPinFolders || parsed.pins.length > maxTreePins)
      throw new Error('Invalid map pin collection.');
    const folders = [defaultPinFolder];
    const folderIds = new Set(['general']);
    const folderNames = new Set(['general']);
    for (const row of Array.isArray(parsed?.folders) ? parsed.folders : []) {
      if (row?.id === 'general' && row.name === 'General' && row.color === 'mint') continue;
      if (folders.length >= maxPinFolders) throw new Error('Too many folders.');
      if (!row || typeof row.id !== 'string' || !idPattern.test(row.id) || folderIds.has(row.id) ||
          !validText(row.name, 45, true) || folderNames.has(row.name.trim().toLocaleLowerCase()) || !validColor(row.color)) throw new Error('Invalid folder.');
      folders.push({ id: row.id, name: row.name.trim(), color: row.color });
      folderIds.add(row.id); folderNames.add(row.name.trim().toLocaleLowerCase());
    }
    const pins: TreePin[] = [];
    const seen = new Set<string>();
    for (const row of Array.isArray(parsed?.pins) ? parsed.pins : []) {
      if (pins.length >= maxTreePins) throw new Error('Too many pins.');
      if (!row || typeof row.nodeId !== 'string' || !idPattern.test(row.nodeId) || seen.has(row.nodeId) ||
          !validText(row.title, pinTitleLimit, true) || !validText(row.note, pinNoteLimit, false) ||
          !folderIds.has(row.folderId) || (row.color !== undefined && !validColor(row.color))) throw new Error('Invalid pin.');
      pins.push({ nodeId: row.nodeId, title: row.title.trim(), note: row.note,
        folderId: folderIds.has(row.folderId) ? row.folderId : 'general',
        ...(validColor(row.color) ? { color: row.color } : {}) });
      seen.add(row.nodeId);
    }
    return { folders, pins };
  } catch { throw new Error('Saved map pins could not be read.'); }
}

export function pinColor(pin: TreePin, folders: PinFolder[]) {
  return pin.color ?? folders.find(folder => folder.id === pin.folderId)?.color ?? 'mint';
}

export function saveTreePin(collection: PinCollection, pin: TreePin): PinCollection {
  if (!idPattern.test(pin.nodeId) || !validText(pin.title, pinTitleLimit, true) || !validText(pin.note, pinNoteLimit, false))
    throw new Error('Enter a valid pin title and note.');
  if (!collection.folders.some(folder => folder.id === pin.folderId) || pin.color !== undefined && !validColor(pin.color))
    throw new Error('Choose a valid folder and color.');
  const exists = collection.pins.some(row => row.nodeId === pin.nodeId);
  if (!exists && collection.pins.length >= maxTreePins) throw new Error('This build has reached its 100-pin limit.');
  const updated = { ...pin, title: pin.title.trim() };
  return { ...collection, pins: exists ? collection.pins.map(row => row.nodeId === pin.nodeId ? updated : row) : [...collection.pins, updated] };
}

export function savePinFolder(collection: PinCollection, folder: PinFolder): PinCollection {
  if (folder.id === 'general' || !idPattern.test(folder.id) || !validText(folder.name, 45, true) || !validColor(folder.color))
    throw new Error('Enter a folder name and choose a color.');
  if (collection.folders.some(row => row.id !== folder.id && row.name.toLocaleLowerCase() === folder.name.trim().toLocaleLowerCase()))
    throw new Error('This folder name already exists.');
  const exists = collection.folders.some(row => row.id === folder.id);
  if (!exists && collection.folders.length >= maxPinFolders) throw new Error('This build has reached its 12-folder limit.');
  const updated = { ...folder, name: folder.name.trim() };
  return { ...collection, folders: exists ? collection.folders.map(row => row.id === folder.id ? updated : row) : [...collection.folders, updated] };
}

export function removePinFolder(collection: PinCollection, id: string): PinCollection {
  if (id === 'general') return collection;
  return {
    folders: collection.folders.filter(folder => folder.id !== id),
    pins: collection.pins.map(pin => pin.folderId === id ? { ...pin, folderId: 'general' } : pin),
  };
}
