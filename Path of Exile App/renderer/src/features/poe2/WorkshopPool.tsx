import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Input } from '@/components/ui/input';
import { inspectPool, type InspectedMod } from '../../../../crafting-engine/poe2/pool-inspection.ts';
import type { ModRecord } from '../../../../crafting-engine/poe2/engine.ts';
import type { SessionState } from './workshop-model';

export function WorkshopPool({ current, selected, target }: {
  current: SessionState; selected: string; target: (mod: ModRecord) => void;
}) {
  const [query, search] = useState('');
  const [side, setSide] = useState('all');
  const [source, setSource] = useState('all');
  const [branchIndex, setBranch] = useState(0);
  const { item, activeOmens } = current.session;
  const { rows, label, branches, notice } = useMemo(() =>
    inspectPool(current.engine, item, selected, activeOmens, branchIndex),
    [current, item, selected, activeOmens, branchIndex]);
  const filtered = rows.filter(r => (side === 'all' || r.mod.affixType === side) &&
    (source === 'all' || r.source === source || (source === 'eligible' && !r.blocked)) &&
    [r.mod.id, r.family, r.mod.text, r.mod.name, ...r.mod.tags].join(' ').toLowerCase().includes(query.toLowerCase()));
  const families = new Map<string, InspectedMod[]>();
  for (const row of filtered.sort((a,b) => b.level - a.level)) {
    const key = [row.mod.affixType, row.source, row.family].join(' · ');
    const list = families.get(key) ?? [];
    list.push(row);
    families.set(key, list);
  }
  return <section className="ws-pool" aria-label="Live modifier pool">
    <div className="ws-panel-title"><h2>Modifier pool</h2>
      <span>{filtered.filter(r => !r.blocked).length} eligible of {filtered.length}</span></div>
    <div className="ws-filters">
      <Input type="search" aria-label="Search modifiers" placeholder="Search text, ID, family or tag"
        value={query} onChange={e => search(e.target.value)}/>
      <SpringSelect aria-label="Affix side" value={side} onChange={e => setSide(e.target.value)}>
        <option value="all">Both sides</option><option value="prefix">Prefixes</option><option value="suffix">Suffixes</option>
      </SpringSelect>
      <SpringSelect aria-label="Pool source" value={source} onChange={e => setSource(e.target.value)}>
        <option value="all">All sources</option><option value="eligible">Eligible only</option>
        {[...new Set(rows.map(r => r.source))].map(s => <option key={s}>{s}</option>)}
      </SpringSelect>
    </div>
    {notice && <p className="ws-note">Selected action unavailable · {notice}</p>}
    {branches.length > 1 ? <label>{branches[0]?.manual ? 'Preview a mark · choose the modifier in the inspector'
      : 'Preview a possible roll · this choice does not steer the craft'}
      <SpringSelect aria-label="Possible outcome branch" value={String(branches[branchIndex] ? branchIndex : 0)}
        onChange={e => setBranch(Number(e.target.value))}>
        {branches.map((b,i) => <option key={i} value={i}>{b.label}</option>)}
      </SpringSelect></label> : <p>{label}</p>}
    <small>T1 is highest. Where published tiers are missing, tiers are estimated by modifier level within each family.
      A forced mod level alone does not set an item-level requirement.</small>
    <div className="ws-pool-rows">
      {[...families].map(([key, entries]) => <details key={key}>
        <summary>{key} · {entries.filter(r => !r.blocked).length}/{entries.length}</summary>
        {entries.map(({ mod, levelLabel, tier, blocked }) => <div key={mod.id} data-enabled={!blocked}>
          <div><strong>{mod.text || mod.name || mod.id}</strong>
            <p>{tier} · {levelLabel} · {blocked ?? 'Eligible'}</p>
            <small>{mod.name} · {mod.id} · {mod.tags.join(' · ')}</small>
            <small>{mod.stats.map(s => s.id + ' ' + s.min + '–' + s.max).join(' · ')}</small></div>
          <Button size="sm" variant="outline" onClick={() => target(mod)}
            disabled={!mod.stats.length || !current.engine.byId.has(mod.id)}
            aria-label={'Target ' + mod.id}>Target</Button>
        </div>)}
      </details>)}
      {!filtered.length && <p>No matching modifiers on this base.</p>}
    </div>
  </section>;
}
