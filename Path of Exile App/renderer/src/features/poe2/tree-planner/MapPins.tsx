import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Pin } from '@/components/ui/icons';
import type { IndexedTreeNode } from '../tree-model';
import { maxPinFolders, maxTreePins, pinColor, pinColors, pinNoteLimit, pinTitleLimit } from './map-pin-model';
import type { PinCollection, PinColor, PinFolder, TreePin } from './map-pin-model';
import './map-pins.css';

const colors = Object.keys(pinColors) as PinColor[];
const colorLabel = (color: PinColor) => color[0].toUpperCase() + color.slice(1);

function ColorDot({ color }: { color: PinColor }) {
  return <span className="poe2-map-pin-dot" style={{ backgroundColor: pinColors[color] }} aria-hidden="true"/>;
}

export function MapPinEditor({ node, collection, onSave, onRemove, onBrowse }: {
  node: IndexedTreeNode; collection: PinCollection;
  onSave: (pin: TreePin) => void; onRemove: (nodeId: string) => void; onBrowse: () => void;
}) {
  const saved = collection.pins.find(pin => pin.nodeId === node.id);
  const [title, setTitle] = useState(saved?.title ?? node.name ?? '');
  const [note, setNote] = useState(saved?.note ?? '');
  const [folderId, setFolderId] = useState(saved?.folderId ?? 'general');
  const [color, setColor] = useState<PinColor | ''>(saved?.color ?? '');
  const [status, setStatus] = useState('');
  useEffect(() => {
    setTitle(saved?.title ?? node.name ?? ''); setNote(saved?.note ?? '');
    setFolderId(saved?.folderId ?? 'general'); setColor(saved?.color ?? '');
  }, [saved, node.id, node.name]);
  const save = () => {
    try {
      onSave({ nodeId: node.id, title, note, folderId, ...(color ? { color } : {}) });
      setStatus('Map pin saved.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to save map pin.'); }
  };
  return <details className="poe2-map-pin-editor">
    <summary><Pin size={14}/>{saved ? <><ColorDot color={pinColor(saved, collection.folders)}/>{saved.title}</> : 'Add map pin'}</summary>
    <div>
      <label>Pin title<Input value={title} maxLength={pinTitleLimit} onChange={event => setTitle(event.target.value)}/></label>
      <label>Short note<Input placeholder="Why this node matters" value={note} maxLength={pinNoteLimit} onChange={event => setNote(event.target.value)}/></label>
      <div className="poe2-map-pin-fields">
        <label>Folder<Select value={folderId} onChange={event => setFolderId(event.target.value)}>
          {collection.folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
        </Select></label>
        <label>Pin color<Select value={color} onChange={event => setColor(event.target.value as PinColor | '')}>
          <option value="">Folder color</option>{colors.map(value => <option key={value} value={value}>{colorLabel(value)}</option>)}
        </Select></label>
      </div>
      <div className="poe2-map-pin-actions">
        <Button size="sm" disabled={!title.trim() || !saved && collection.pins.length >= maxTreePins} onClick={save}>{saved ? 'Save pin' : 'Create pin'}</Button>
        {saved && <Button size="sm" variant="ghost" onClick={() => {
          try { onRemove(node.id); setStatus('Map pin removed.'); }
          catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to remove map pin.'); }
        }}>Remove pin</Button>}
        <Button size="sm" variant="ghost" onClick={onBrowse}>Browse pins</Button>
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  </details>;
}

export function MapPinsPanel({ collection, query, nodes, goals, canReveal, canQueue, onReveal, onQueue,
  onSaveFolder, onRemoveFolder, temporary, warning }: {
  collection: PinCollection; query: string; nodes: Map<string, IndexedTreeNode>; goals: string[];
  canReveal: (id: string) => boolean; canQueue: (id: string) => boolean;
  onReveal: (id: string) => void; onQueue: (id: string) => void;
  onSaveFolder: (folder: PinFolder) => void; onRemoveFolder: (id: string) => void; temporary: boolean; warning: string;
}) {
  const [editing, setEditing] = useState<PinFolder>();
  const [status, setStatus] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const matches = collection.pins.filter(pin => !needle ||
    [pin.title, pin.note, nodes.get(pin.nodeId)?.name, collection.folders.find(folder => folder.id === pin.folderId)?.name]
      .filter(Boolean).join(' ').toLocaleLowerCase().includes(needle));
  const saveFolder = () => {
    if (!editing) return;
    try { onSaveFolder(editing); setEditing(undefined); setStatus('Folder saved.'); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to save folder.'); }
  };
  return <section className="poe2-map-pins-panel" aria-label="Build map pins">
    <header>
      <div><strong>Build map pins</strong><p>{collection.pins.length} / {maxTreePins} pins · {collection.folders.length} folders</p></div>
      <Button size="sm" variant="outline" disabled={collection.folders.length >= maxPinFolders}
        onClick={() => { setEditing({ id: crypto.randomUUID(), name: '', color: 'mint' }); setStatus(''); }}>New folder</Button>
    </header>
    {editing && <div className="poe2-map-pin-folder-form">
      <label>Folder name<Input value={editing.name} maxLength={45} onChange={event => setEditing({ ...editing, name: event.target.value })}/></label>
      <label>Folder color<Select value={editing.color} onChange={event => setEditing({ ...editing, color: event.target.value as PinColor })}>
        {colors.map(color => <option key={color} value={color}>{colorLabel(color)}</option>)}
      </Select></label>
      <div className="poe2-map-pin-actions">
        <Button size="sm" disabled={!editing.name.trim()} onClick={saveFolder}>Save folder</Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(undefined)}>Cancel</Button>
        {collection.folders.some(folder => folder.id === editing.id) && <Button size="sm" variant="ghost"
          onClick={() => {
            try { onRemoveFolder(editing.id); setEditing(undefined); setStatus('Folder removed. Pins moved to General.'); }
            catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to remove folder.'); }
          }}>Remove folder</Button>}
      </div>
    </div>}
    {!matches.length && <p>{needle ? 'No matching pins.' : 'Select a tree node and open Add map pin in the inspector.'}</p>}
    {collection.folders.map(folder => {
      const pins = matches.filter(pin => pin.folderId === folder.id);
      if (needle && !pins.length) return null;
      return <details key={folder.id} className="poe2-map-pin-folder" open>
        <summary><ColorDot color={folder.color}/><strong>{folder.name}</strong><span>{pins.length}</span></summary>
        {folder.id !== 'general' && <Button size="xs" variant="ghost" onClick={() => { setEditing(folder); setStatus(''); }}>Edit folder</Button>}
        {pins.map(pin => {
          const queued = goals.includes(pin.nodeId), available = canReveal(pin.nodeId);
          return <div className="poe2-map-pin-row" key={pin.nodeId}>
            <button type="button" className="poe2-map-pin-reveal" disabled={!available} onClick={() => onReveal(pin.nodeId)}>
              <ColorDot color={pinColor(pin, collection.folders)}/>
              <span><strong>{pin.title}</strong><small>{nodes.get(pin.nodeId)?.name || 'Node ' + pin.nodeId}{!available ? ' · unavailable in this class' : ''}</small>
                {pin.note && <small>{pin.note}</small>}</span>
            </button>
            <Button size="xs" variant="outline" aria-pressed={queued} disabled={!queued && !canQueue(pin.nodeId)}
              aria-label={(queued ? 'Remove ' : 'Queue ') + pin.title + ' route goal'} onClick={() => onQueue(pin.nodeId)}>{queued ? 'Queued' : 'Queue'}</Button>
          </div>;
        })}
        {!pins.length && <p>No pins in this folder.</p>}
      </details>;
    })}
    {status && <p role="status">{status}</p>}
    {temporary && <p role="note">{warning}</p>}
  </section>;
}
