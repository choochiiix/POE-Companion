import { useRef, useState } from 'react';
import {
  addReference, maxCollections, parseNotebook, referenceKey, saveReference,
  type NotebookCollection, type NotebookEntry, type NotebookStore, type SavedCitation,
} from './notebook-model';

const storageKey = 'poe-companion.poe2.research-notebooks.v1';
let sessionNotebook: NotebookStore | undefined;
type Storage = { data: NotebookStore; raw: string | null; canPersist: boolean; warning: string };

function read(): Storage {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
    const data = parseNotebook(raw);
    return {
      data: sessionNotebook ?? data, raw, canPersist: !sessionNotebook,
      warning: sessionNotebook ? 'Notebook edits are session only. Export to keep them.' : '',
    };
  } catch {
    return { data: sessionNotebook ?? { schemaVersion: 1, collections: [] }, raw, canPersist: false,
      warning: 'Notebook storage is unavailable or invalid. Existing stored records are preserved; edits remain in this session.' };
  }
}

export function useResearchNotebook(buildId: string, buildName: string) {
  const [storage, setStorage] = useState(read);
  const latest = useRef(storage);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState(false);
  const [message, setMessage] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const collections = storage.data.collections.filter(collection => collection.buildId === buildId);
  const active = collections.find(collection => collection.id === chosen[buildId]) ?? collections[0];
  const reference = active?.references.find(entry => referenceKey(entry) === referenceId) ?? active?.references[0];

  function commit(change: (store: NotebookStore) => NotebookStore) {
    try {
      const previous = latest.current;
      const data = parseNotebook(JSON.stringify(change(previous.data)));
      const encoded = JSON.stringify(data);
      let next: Storage = { ...previous, data };
      if (previous.canPersist) {
        try {
          if (localStorage.getItem(storageKey) !== previous.raw) throw new Error('Notebook changed elsewhere.');
          localStorage.setItem(storageKey, encoded);
          next = { data, raw: encoded, canPersist: true, warning: '' };
          sessionNotebook = undefined;
        } catch {
          next = { ...previous, data, canPersist: false, warning: 'Notebook could not be saved or changed elsewhere. Existing stored records are preserved; export these session edits.' };
          sessionNotebook = data;
        }
      } else sessionNotebook = data;
      latest.current = next;
      setStorage(next);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Notebook change could not be saved.');
      return false;
    }
  }

  function select(id: string) {
    setChosen(old => ({ ...old, [buildId]: id }));
    setReferenceId('');
    setMessage('');
  }

  function newCollection(name: string): NotebookCollection {
    return { id: crypto.randomUUID(), buildId, buildName, name: name.trim(), notes: '', references: [] };
  }

  function create(name: string) {
    if (!name.trim()) return;
    const collection = newCollection(name);
    if (commit(store => ({ ...store, collections: [...store.collections, collection] }))) {
      select(collection.id);
      setMessage('Collection created.');
      setOpened(true);
    }
  }

  function updateCollection(update: (collection: NotebookCollection) => NotebookCollection) {
    if (!active) return;
    commit(store => ({ ...store, collections: store.collections.map(collection => collection.id === active.id
      ? { ...update(collection), buildName } : collection) }));
  }

  function add(entries: NotebookEntry[], version: string, citation?: SavedCitation) {
    if (!entries.length) return;
    const initial = active ?? newCollection('Research notes');
    if (commit(store => {
      let collection = store.collections.find(value => value.id === initial.id) ?? initial;
      for (const entry of entries) collection = addReference(collection, saveReference(entry, version), citation);
      return { ...store, collections: store.collections.some(value => value.id === collection.id)
        ? store.collections.map(value => value.id === collection.id ? collection : value)
        : [...store.collections, collection] };
    })) {
      setChosen(old => ({ ...old, [buildId]: initial.id }));
      setReferenceId(referenceKey(entries[0]));
      setOpened(true);
      setMessage(citation ? 'Citation saved.' : 'Reference saved to ' + initial.name + '.');
    }
  }

  function remove() {
    if (!active || !window.confirm('Delete this collection and its saved notes?')) return;
    if (commit(store => ({ ...store, collections: store.collections.filter(collection => collection.id !== active.id) }))) {
      setReferenceId('');
      setMessage('Collection removed.');
    }
  }

  function updateReference(notes: string) {
    if (!reference) return;
    updateCollection(collection => ({ ...collection, references: collection.references.map(row => referenceKey(row) === referenceKey(reference)
      ? { ...row, notes } : row) }));
  }

  function removeReference(id: string) {
    if (!reference || !window.confirm('Remove this saved reference and its notes?')) return;
    updateCollection(collection => ({ ...collection, references: collection.references.filter(entry => referenceKey(entry) !== id) }));
    setReferenceId('');
  }

  return {
    storage, collections, active, reference, opened, setOpened, message, select, create, updateCollection, add, remove,
    setReferenceId, updateReference, removeReference, canCreate: storage.data.collections.length < maxCollections,
  };
}
export type NotebookController = ReturnType<typeof useResearchNotebook>;
