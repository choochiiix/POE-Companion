import { fetchJson } from '@/adapters/api';

type Rect = { x: number; y: number; w: number; h: number };
type AtlasFile = { frames: Record<string, { frame: Rect }>; meta: { image: string } };
export type Poe2Sprite = { image: HTMLImageElement; rect: Rect };

const atlasNames = ['background', 'frame', 'group-background', 'jewel', 'line', 'skills'] as const;

export async function loadPoe2TreeAssets() {
  const atlases = new Map<string, Map<string, Poe2Sprite>>();
  await Promise.all(atlasNames.map(async name => {
    const atlas = await fetchJson<AtlasFile>(`/poe2/tree/assets/${name}.json`);
    const image = new Image();
    image.src = `/poe2/tree/assets/${atlas.meta.image}`;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`Could not load tree artwork: ${atlas.meta.image}`));
    });
    atlases.set(name, new Map(Object.entries(atlas.frames).map(([key, value]) => [key, {
      image, rect: value.frame,
    }])));
  }));
  return (atlas: string, key: string): Poe2Sprite | undefined => atlases.get(atlas)?.get(`${atlas}:${key}`);
}

export type Poe2SpriteLookup = Awaited<ReturnType<typeof loadPoe2TreeAssets>>;
