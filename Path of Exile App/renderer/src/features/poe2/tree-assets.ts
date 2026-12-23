import { fetchJson } from '@/adapters/api';

type Rect = { x: number; y: number; w: number; h: number };
type AtlasFile = { frames: Record<string, { frame: Rect }>; meta: { image: string } };
export type Poe2Sprite = { image: HTMLImageElement; rect: Rect };

// Only sheets used by the canvas; inactive icons are a separate official atlas.
const atlasNames = ['background', 'frame', 'skills', 'skills-disabled'] as const;

export async function loadPoe2TreeAssets(sheets: readonly string[] = atlasNames) {
  const atlases = new Map<string, Map<string, Poe2Sprite>>();
  await Promise.all(sheets.map(async name => {
    try {
      const atlas = await fetchJson<AtlasFile>(`/poe2/tree/assets/${name}.json`);
      if (!atlas || !atlas.meta || atlas.meta.image !== `${name}.webp` || !atlas.frames || typeof atlas.frames !== 'object') return;
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error(`Could not load tree artwork: ${name}`));
        image.src = `/poe2/tree/assets/${name}.webp`;
      });
      if (!image.naturalWidth || !image.naturalHeight) return;
      const frames = new Map<string, Poe2Sprite>();
      for (const [key, value] of Object.entries(atlas.frames)) {
        const r = value?.frame;
        if (!r || ![r.x, r.y, r.w, r.h].every(Number.isSafeInteger) || r.x < 0 || r.y < 0 ||
            r.w <= 0 || r.h <= 0 || r.x + r.w > image.naturalWidth || r.y + r.h > image.naturalHeight) continue;
        frames.set(key, { image, rect: r });
      }
      atlases.set(name, frames);
    } catch { /* A failed sheet must not hide other usable artwork. */ }
  }));
  return (atlas: string, key: string): Poe2Sprite | undefined => {
    const frames = atlases.get(atlas);
    // Skill frames already contain their exact type/state prefix; other sheets
    // use the atlas name as their prefix in the bundled manifest.
    return frames?.get(key) ?? frames?.get(`${atlas}:${key}`);
  };
}

export type Poe2SpriteLookup = Awaited<ReturnType<typeof loadPoe2TreeAssets>>;
