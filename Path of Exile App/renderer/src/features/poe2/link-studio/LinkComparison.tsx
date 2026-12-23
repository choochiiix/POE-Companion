import { useMemo } from 'react';
import { gemParts } from '../gem-card';
import { analyzeSupports } from '../theory-lab/support-analysis';
import type { PoE2SkillGroup, SkillGem } from '../skills-types';
import type { Links } from './model';
import { changedSockets } from './sandbox-model';

export function useLinkAnalysis(skill: SkillGem, gems: SkillGem[], knownTypes: string[], links: Links, group?: Record<string, unknown>) {
  return useMemo(() => {
    const byId = new Map(gems.map(gem => [gem.id, gem]));
    const source = [...new Set(links.supports)].flatMap(id => {
      const gem = byId.get(id);
      return gem?.kind === 'support' ? [{ ...gem }] : [];
    });
    const context: Partial<PoE2SkillGroup> = {
      supportMetadata: links.supportMetadata,
      skillDefinitionId: typeof group?.skillDefinitionId === 'string' ? group.skillDefinitionId : undefined,
      statSetId: typeof group?.statSetId === 'string' ? group.statSetId : undefined,
      skillPart: typeof group?.skillPart === 'number' ? group.skillPart : undefined,
      enabled: group?.enabled !== false,
    };
    return analyzeSupports({ ...skill }, source, knownTypes, links.supports, context);
  }, [skill, gems, knownTypes, links, group]);
}

function sourceInfo(id: string, links: Links, gems: SkillGem[]) {
  if (!id) return { name: 'Empty', cost: '—', requirements: '—' };
  const gem = gems.find(gem => gem.id === id);
  if (!gem) return { name: id, cost: 'Unavailable', requirements: 'Unavailable' };
  const metadata = links.supportMetadata?.[id];
  const multiplier = gem.skillDefinitions.find(grant => grant.supportRules)?.supportRules?.costMultiplier;
  const level = metadata?.level;
  const part = gemParts(gem).find(row => metadata?.statSetId ? row.set.id === metadata.statSetId : row.skill.supportRules);
  const row = level !== undefined ? part?.set.levels.find(row => row.level === level) : undefined;
  const alignment = Object.entries(gem.requirementWeights).filter(([, weight]) => weight > 0).map(([key, value]) => `${key.slice(0,3)} ${value}`).join(' / ');
  const requirements = [level === undefined ? 'Level unspecified' : `Level ${level}`, metadata?.quality === undefined ? 'Quality unspecified' : `Quality ${metadata.quality}%`,
    row?.requiredLevel !== undefined ? `Required character level ${row.requiredLevel}` : 'Character level unspecified', alignment ? `Source attribute weights ${alignment}` : ''].filter(Boolean).join(' · ');
  return { name: gem.name, cost: metadata?.enabled === false ? 'Disabled' : multiplier === undefined ? 'Unspecified' : `${multiplier}%`, requirements };
}

export function LinkComparison({ reference, candidate, skill, gems, knownTypes, group }: {
  reference: Links; candidate: Links; skill: SkillGem; gems: SkillGem[]; knownTypes: string[]; group?: Record<string, unknown>;
}) {
  const a = useLinkAnalysis(skill, gems, knownTypes, reference, group);
  const b = useLinkAnalysis(skill, gems, knownTypes, candidate, group);
  const changes = changedSockets(reference, candidate);
  const summary = (links: Links, analysis: typeof a) => {
    const active = links.supports.filter(id => links.supportMetadata?.[id]?.enabled !== false);
    const rows = analysis.filter(row => !row.disabled);
    return active.length === 0 ? 'No enabled supports' : rows.some(row => row.state === 'ineligible') ? 'Source conflict' : rows.length !== active.length || rows.some(row => row.state === 'unverified') ? 'Needs review' : 'Source types compatible';
  };
  return <section className="link-ab-comparison" aria-label="A B link comparison">
    <div className="link-ab-heading"><strong>Instant A/B</strong><span>{changes.length} changed {changes.length === 1 ? 'socket' : 'sockets'}</span></div>
    <div className="link-ab-gates"><div><span>A · Reference</span><b>{summary(reference, a)}</b></div><div><span>B · Draft</span><b>{summary(candidate, b)}</b></div></div>
    {!changes.length && <p className="link-studio-note">The socket assignments and saved support settings match A.</p>}
    {changes.map(change => {
      const before = sourceInfo(change.before, reference, gems);
      const after = sourceInfo(change.after, candidate, gems);
      return <details className="link-ab-change" key={change.index}>
        <summary>{change.index < 5 ? `Socket ${change.index + 1}` : `Imported ${change.index - 4}`}<small>{before.name} → {after.name} · multiplier {before.cost} → {after.cost}</small></summary>
        <div className="link-ab-change-detail"><span>Source multiplier</span><b>{before.cost} → {after.cost}</b>
          <span>A requirements</span><small>{before.requirements}</small><span>B requirements</span><small>{after.requirements}</small>
          {!!change.changedSettings.length && <><span>Changed settings</span><small>{change.changedSettings.join(', ')}</small></>}
        </div>
      </details>;
    })}
    {b.some(row => row.state !== 'eligible' && !row.disabled) && <details className="link-ab-change"><summary>Source compatibility evidence</summary><ul>{[...new Set(b.filter(row => row.state !== 'eligible' && !row.disabled).flatMap(row => row.reasons))].map(reason => <li key={reason}>{reason}</li>)}</ul></details>}
    <p className="link-studio-note">Multipliers and requirements come from individual gem source records.</p>
  </section>;
}
