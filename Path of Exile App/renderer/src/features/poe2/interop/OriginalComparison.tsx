import { useMemo, useState } from 'react';
import { isRecord } from '../character-model';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { importPob } from './guidance';
import { changedComparisonFields } from './reimport';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';

type Props = {
  build: Build;
  data: Poe2CalculationData;
  encounter: NonNullable<Parameters<typeof evaluateBuild>[5]> & { penalty: number; enemy: number };
};

export function OriginalComparison({ build, data, encounter }: Props) {
  const [opened, setOpened] = useState(false);
  const source = isRecord(build.pobSource) ? build.pobSource : undefined;
  const baseline = useMemo(() => {
    if (!opened || !Array.isArray(source?.xml) || !source.xml.every(s => typeof s === 'string')) return;
    try { return importPob(source.xml.join(''), data).build; }
    catch { return; }
  }, [opened, source, data]);
  const current = useMemo(() => {
    if (!baseline) return;
    try { return evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter); }
    catch { return; }
  }, [baseline, build, data, encounter]);
  if (!Array.isArray(source?.referenceStats) || !source.referenceStats.length) return null;
  const changes = baseline ? changedComparisonFields(baseline, build) : [];
  const stats = source.referenceStats.filter(isRecord);
  return <details className="poe2-foreign-original" onToggle={e => setOpened(e.currentTarget.open)}>
    <summary>Original PoB2 comparison values · {stats.length}</summary>
    {opened && <>
      <p>{!baseline ? 'Original build unavailable.' : changes.length
        ? 'Stale after local changes to ' + changes.join(', ') + '.'
        : 'Original build inputs retained.'} The Lab encounter is independent. Damage comparisons require matching skill, timing and enemy settings.</p>
      {([['Life','life'], ['Mana','mana'], ['EnergyShield','energyShield']] as const).map(([name,key]) => {
        const rows = stats.filter(row => row.name === name);
        const value = rows.length === 1 && typeof rows[0].value === 'number' ? rows[0].value : undefined;
        const gate = current && evaluateBuildMetricEligibility(current, 'resources.' + key);
        const result = current?.result.resources[key].value;
        const reason = changes.length ? 'The build changed.' : gate?.status !== 'eligible'
          ? gate?.reasons[0] ?? 'Current inputs are incomplete.' : undefined;
        return <p key={key}><strong>{key === 'energyShield' ? 'Energy Shield' : name}</strong>
          {' · Original '}{value ?? 'unavailable'}{' · Companion '}
          {reason || result == null ? 'unavailable. ' + (reason ?? 'Missing result.') : result}
        </p>;
      })}
      <details><summary>All original values</summary>
        {stats.map((row,i) => <p key={i}>{String(row.name)} · {String(row.value)}</p>)}
      </details>
    </>}
  </details>;
}
