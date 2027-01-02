import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMemo, useState } from 'react';
import { isRecord } from '../character-model';
import { comparisonRows } from './comparison';
import { evaluateBuild } from '../evaluation';
import { importPob } from './guidance';
import { changedComparisonFields, sameRecord } from './reimport';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';

type Props = {
  build: Build;
  data: Poe2CalculationData;
  encounter: NonNullable<Parameters<typeof evaluateBuild>[5]> & { penalty: number; enemy: number };
};

export function OriginalComparison({ build, data, encounter }: Props) {
  const [opened, setOpened] = useState(false);
  const [confirmed, confirm] = useState<{build: Build; encounter: Props['encounter']}>();
  const [filter, setFilter] = useState('');
  const confirmedScenario = confirmed?.build === build && confirmed.encounter === encounter;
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
  const archived = isRecord(baseline?.pobSource) ? baseline.pobSource.referenceStats : undefined;
  const stats = (Array.isArray(archived) ? archived : source.referenceStats).filter(isRecord);
  if (baseline && !sameRecord(archived, source.referenceStats)) changes.push('reference snapshot');
  const rows = opened ? comparisonRows(stats, current, !!changes.length, confirmedScenario) : [];
  const visible = rows.filter(row => row.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const unmatched = visible.filter(row => !row.mapped);
  function downloadReport() {
    const report = rows.map(({position, name, metricId, original, current, delta, reason, unit, breakdown}) =>
      ({position, name, metricId, original: original ?? null, current: current ?? null,
        difference: delta ?? null, unit, reason, breakdown}));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1, ruleset:current?.result.ruleset, confirmedScenario,
      weaponSet:build.weaponSet ?? 1, skill:current?.result.skillIdentity, changes, report}, null, 2)],
      {type:'application/json'}));
    link.download = 'companion-comparison.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <details className="poe2-foreign-original" onToggle={e => setOpened(e.currentTarget.open)}>
    <summary>Original PoB2 comparison values · {stats.length}</summary>
    {opened && <>
      <p>{!baseline ? 'Original build unavailable.' : changes.length
        ? 'Stale after local changes to ' + changes.join(', ') + '.'
        : 'Original build inputs retained.'} The Lab encounter is independent. Damage comparisons require matching skill, timing and enemy settings.</p>
      {current?.result.skillIdentity && <p>Set {String(build.weaponSet ?? 1)} · {current.result.skillIdentity.skillId}
        {' · Part '}{current.result.skillIdentity.skillPart} · {current.result.skillIdentity.statSetId ?? 'No verified component'}</p>}
      <p>{rows.filter(row => row.current !== undefined).length} of {stats.length} values comparable.
        Differences are Companion minus original. Expand a stat for its inputs.</p>
      {baseline && !changes.length && <label>
        <input type="checkbox" checked={confirmedScenario}
          onChange={event => confirm(event.target.checked ? {build, encounter} : undefined)}/>
        I confirmed the same weapon set, skill part, timing, enemy, buffs and resistance penalty.
      </label>}
      <div className="experiment-actions">
        <Input type="search" aria-label="Find a comparison stat" placeholder="Find a stat" value={filter}
          onChange={event => setFilter(event.target.value)}/>
        <Button variant="outline" onClick={downloadReport}>Download comparison</Button>
      </div>
      {!visible.length && <p>No matching stats.</p>}
      {visible.filter(row => row.mapped).map(({ name, original, current, delta, reason, unit, breakdown }, i) =>
        <details key={i}>
          <summary><strong>{name}</strong> · Original {original ?? 'unavailable'}{original !== undefined && unit} · Companion {current ?? 'unavailable'}{current !== undefined && unit}
            {delta !== undefined && (delta === 0 ? ' · Match' : ' · Difference ' + (delta > 0 ? '+' : '') + delta + unit)}
          </summary>
          {reason && <p>{reason}</p>}
          {breakdown && <>
            <p>{reason && 'Provisional inputs only. '}Base including flat bonuses {breakdown.base}
              {' · Increased '}{breakdown.increased}%{' · Multiplier ×'}{Number(breakdown.more.toFixed(6))}</p>
            {breakdown.components?.map(part => <p key={part.id}>{part.label} · {part.value}{part.unit ?? ''}</p>)}
            {breakdown.contributions.map((mod, index) => <p key={index}>
              {mod.sourceId} · {mod.kind === 'BASE' ? 'Flat' : mod.kind === 'INC' ? 'Increased' : 'More'}
              {' '}{mod.value}{mod.kind !== 'BASE' && '%'}
            </p>)}
          </>}
        </details>)}
      {!!unmatched.length && <details><summary>Reference only · {unmatched.length}</summary>
        {unmatched.map((row,i) => <p key={i}>{row.name} · {row.original ?? 'unavailable'}{row.original !== undefined && row.unit} · {row.reason}</p>)}
      </details>}
    </>}
  </details>;
}
