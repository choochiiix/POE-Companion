import { useEffect, useState } from 'react';
import { portraitCell } from './character-model';
import { loadPoe2TreeAssets } from './tree-assets';
import type { Branch } from './tree-layout';

// Keep small portraits for both viewers instead of retaining ten full-size atlases.
const cache = new Map<string, HTMLCanvasElement>();
const pending = new Map<string, Promise<void>>();
async function loadClass(name: string) {
  const sheet = 'background-' + name.toLowerCase();
  const lookup = await loadPoe2TreeAssets([sheet]);
  for (const index of [1, 2, 3, 4]) {
    const sprite = lookup(sheet, 'class' + name + ':Class' + index);
    if (!sprite) continue;
    const { x, y, w, h } = sprite.rect;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 512;
    const context = tile.getContext('2d');
    if (!context) continue;
    context.imageSmoothingQuality = 'high';
    context.drawImage(sprite.image, x, y, w, h, 0, 0, 512, 512);
    cache.set(name + index, tile);
  }
}

export function useBranchArt(branches: Branch[], active = true) {
  const [portraits, setPortraits] = useState(() => new Map(cache));
  useEffect(() => {
    if (!active || !branches.length) return;
    let live = true;
    const queue = [
      ...new Set(
        branches
          .filter((b) => !cache.has(b.className + portraitCell(b.id)))
          .map((b) => b.className),
      ),
    ];
    const next = async () => {
      while (live && queue.length) {
        const name = queue.shift()!;
        if (!pending.has(name))
          pending.set(
            name,
            loadClass(name).finally(() => pending.delete(name)),
          );
        await pending.get(name);
        if (live) setPortraits(new Map(cache));
      }
    };
    setPortraits(new Map(cache));
    void next();
    void next();
    return () => {
      live = false;
    };
  }, [active, branches]);
  return portraits;
}
