import type { Build } from '../platform.ts';

export type Revision = { build: Build; label: string; time: number; size: number };
export type Timeline = { revisions: Revision[]; cursor: number };
const maxRevisions = 40;
const maxCharacters = 2_500_000;

function changeLabel(previous: Build, next: Build) {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  const changed = [...keys].filter(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]));
  if (!changed.length) return '';
  const labels: Record<string, string> = {
    className: String(next.className || 'Class'), ascendancy: String(next.ascendancy || 'Base class'),
    level: 'Level ' + (next.level ?? 1), tree: 'Passive tree', poe2Skills: 'Skill links',
    weaponSet: 'Weapon set ' + (next.weaponSet ?? 1), weaponSets: 'Weapons',
    equipment: 'Equipment', calculation: 'Calculation inputs', pobSource: 'Build import',
  };
  const known = changed.map(key => labels[key]).filter(Boolean);
  return known.length ? known.slice(0, 3).join(' · ') : 'Build edit';
}

/** Only record states actually accepted by the build store. Failed writes cannot move the cursor. */
export function recordBuild(history: Timeline | undefined, build: Build, restoring?: Revision): Timeline {
  const current = history?.revisions[history.cursor];
  if (history && current?.build === build) return history;
  const label = current ? changeLabel(current.build, build) : 'Session start';
  if (history && !label) return history;
  const encoded = JSON.stringify(build);
  if (history && restoring && JSON.stringify(restoring.build) === encoded) {
    const cursor = history.revisions.indexOf(restoring);
    if (cursor !== -1) return { ...history, cursor };
  }
  const revisions = history ? history.revisions.slice(0, history.cursor + 1) : [];
  revisions.push({ build, label, time: Date.now(), size: encoded.length });
  let size = revisions.reduce((sum, entry) => sum + entry.size, 0);
  while (revisions.length > 1 && (size > maxCharacters || revisions.length > maxRevisions)) {
    size -= revisions.shift()!.size;
  }
  return { revisions, cursor: revisions.length - 1 };
}
