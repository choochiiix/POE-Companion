import type { SkillGem } from '../skills-types.ts';
import { resolveGroupSupports, type GroupSupportLink } from '../phase33-group-support-resolution.ts';

/** A link may apply only to a triggered grant. Keep this evidence separate from
 * permission to apply its modifiers to the selected component. */
export function grantLinks(active: SkillGem, links: GroupSupportLink[], types: string[]) {
  const evidence = new Map<string, string[]>();
  if (links.length > 6 || new Set(links.map(link => link.instanceId)).size !== links.length) return evidence;
  for (const grant of active.skillDefinitions) {
    if (!grant.sourceGrantId || !active.grantIds.includes(grant.sourceGrantId)) continue;
    let accepted = links;
    let result = resolveGroupSupports(active, grant.id, accepted, types);
    if (result.state !== 'eligible' && active.skillDefinitions.length > 1) {
      // Start from independently legal supports, then retry positive dependencies.
      // A conflict or unknown exclusion blocks the grant instead of choosing a winner.
      accepted = [];
      for (let pass = 0; pass < links.length; pass++) {
        const ready = links.filter(link => !accepted.includes(link) &&
          resolveGroupSupports(active, grant.id, [...accepted, link], types).state === 'eligible');
        if (!ready.length) break;
        accepted.push(...ready);
      }
      result = resolveGroupSupports(active, grant.id, accepted, types);
      const scoped = { ...active, skillDefinitions: active.skillDefinitions.map(d => d === grant
        ? { ...d, types: result.effectiveTypes ?? d.types } : d) };
      if (links.some(link => !accepted.includes(link) &&
        resolveGroupSupports(scoped, grant.id, [link], types).state !== 'ineligible')) continue;
    }
    if (result.state !== 'eligible') continue;
    for (const key of result.activeInstanceIds)
      evidence.set(key, [...(evidence.get(key) ?? []), grant.id]);
  }
  return evidence;
}
