import { useCallback, useEffect, useState } from 'react';

const key = 'poe-companion.poe2.tree-bookmarks.v1';
export const favoriteLimit = 40;
const recentLimit = 24;
type Bookmarks = { favorites: string[]; recent: string[] };
let memory: Bookmarks = { favorites: [], recent: [] };
let temporaryMemory = false;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,40}$/.test(id);

function validIds(value: unknown, limit: number) {
  return Array.isArray(value) ? [...new Set(value.filter(validId))].slice(0, limit) : [];
}

function readBookmarks(): Bookmarks {
  if (temporaryMemory) return memory;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return memory;
    if (raw.length > 10000) return memory;
    const parsed = JSON.parse(raw) as Partial<Bookmarks>;
    return memory = { favorites: validIds(parsed?.favorites, favoriteLimit), recent: validIds(parsed?.recent, recentLimit) };
  } catch { return memory; }
}

export function useTreeBookmarks() {
  const [bookmarks, setBookmarks] = useState(readBookmarks);
  const [temporary, setTemporary] = useState(temporaryMemory);
  useEffect(() => {
    memory = bookmarks;
    try { localStorage.setItem(key, JSON.stringify(bookmarks)); temporaryMemory = false; setTemporary(false); }
    catch { temporaryMemory = true; setTemporary(true); }
  }, [bookmarks]);
  const remember = useCallback((id: string) => {
    if (!validId(id)) return;
    setBookmarks(previous => previous.recent[0] === id ? previous : {
      ...previous, recent: [id, ...previous.recent.filter(row => row !== id)].slice(0, recentLimit),
    });
  }, []);
  const toggleFavorite = useCallback((id: string) => {
    if (!validId(id)) return;
    setBookmarks(previous => {
      if (previous.favorites.includes(id)) return { ...previous, favorites: previous.favorites.filter(row => row !== id) };
      if (previous.favorites.length >= favoriteLimit) return previous;
      return { ...previous, favorites: [id, ...previous.favorites] };
    });
  }, []);
  return { ...bookmarks, remember, toggleFavorite, temporary };
}
