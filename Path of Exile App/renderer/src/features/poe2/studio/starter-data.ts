import { useEffect, useState } from 'react';
import { poe2Patch, poe2SnapshotVersion } from '../platform';
import { fetchJson } from '@/adapters/api';
import type { Poe2CharacterData } from '../character-model';
import type { ItemCatalogData } from '../items-types';
import type { SkillsSnapshot } from '../skills-types';

export interface StarterData {
  snapshotId: string;
  patch: string;
  characters: Poe2CharacterData;
  skills: Pick<SkillsSnapshot, 'gems'>;
  items: Pick<ItemCatalogData, 'bases'>;
}

export function useStarterData(enabled: boolean) {
  const [state, setState] = useState<{ data?: StarterData; error?: string }>({});
  useEffect(() => {
    if (!enabled || state.data) return;
    let live = true;
    fetchJson<StarterData>('/poe2/studio/starter-data.json')
      .then(data => {
        if (data.snapshotId !== poe2SnapshotVersion || data.patch !== poe2Patch ||
            !Array.isArray(data.characters?.classes) || !Array.isArray(data.skills?.gems) || !Array.isArray(data.items?.bases))
          throw Error('The starter choices do not match the installed snapshot.');
        if (live) setState({ data });
      })
      .catch(error => { if (live) setState({ error: String(error) }); });
    return () => { live = false; };
  }, [enabled, state.data]);
  return state;
}
