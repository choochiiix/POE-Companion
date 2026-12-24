import { supportSockets } from '../skills-model.ts';
import type { Links } from './model.ts';

export function changedSockets(reference: Links, candidate: Links) {
  const a = [...supportSockets(reference.supports, reference.supportMetadata), ...reference.supports.slice(5)];
  const b = [...supportSockets(candidate.supports, candidate.supportMetadata), ...candidate.supports.slice(5)];
  const settings = ['level', 'quality', 'enabled', 'verified', 'statSetId'] as const;
  return Array.from({ length: Math.max(a.length, b.length) }, (_, index) => {
    const before = a[index] ?? '';
    const after = b[index] ?? '';
    const changedSettings = before && after && before === after ? settings.filter(key =>
      reference.supportMetadata?.[before]?.[key] !== candidate.supportMetadata?.[after]?.[key]) : [];
    return { index, before, after, changedSettings };
  }).filter(row => row.before !== row.after || row.changedSettings.length > 0);
}
