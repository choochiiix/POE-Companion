import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { stageScoutCraftPlan } from '../craft-lab/scout-plan';
import type { ItemRecord, ModRecord } from '../items-types';
import { evaluateTargets, shoppingChecklist, targetKey, type Capacity, type Target } from './target-model';
import './target-planner.css';

type Props = {
  targets: Target[];
  base?: ItemRecord;
  mods: Map<string, ModRecord>;
  level: number;
  capacity?: Capacity;
  warning?: string;
  onRemove: (target: Target) => void;
};

export function AffixTargetPlanner({ targets, base, mods, level, capacity, warning, onRemove }: Props) {
  const [copyStatus, setCopyStatus] = useState('');
  const [showChecklist, setShowChecklist] = useState(false);
  const [stageError, setStageError] = useState('');
  const plan = evaluateTargets(targets, base, mods, level, capacity);
  const checklist = shoppingChecklist(base, level, capacity, plan);
  const stageBlocked = !targets.length ? 'Mark at least one exact target.' :
    !base ? 'Choose a crafting base.' :
    !Number.isSafeInteger(level) || level < 1 || level > 100 ? 'Set an item level between 1 and 100.' :
    base.dropLevel !== null && level < base.dropLevel ? 'Requires base drop level ' + base.dropLevel + '.' :
    !capacity ? 'Load canonical crafting data to verify capacity.' :
    plan.blockers ? 'Resolve the marked target blockers before staging.' : '';
  function stage() {
    if (stageBlocked || !base) return;
    try {
      setStageError('');
      stageScoutCraftPlan({ baseId: base.id, baseName: base.name, itemLevel: level, targets });
    } catch (error) {
      setStageError(String(error));
    }
  }
  return <section className="affix-target-planner" aria-label="Affix target planner">
    <header><div><h3>Affix target planner</h3><p>Mark exact tiers in the ladder. The plan follows the selected base and item level B.</p></div>
      <div className="item-scout-actions">
      <Button size="sm" variant="outline" disabled={!targets.length} onClick={async () => {
        try { await navigator.clipboard.writeText(checklist); setCopyStatus('Shopping checklist copied.'); }
        catch { setShowChecklist(true); setCopyStatus('Clipboard unavailable. Select and copy the checklist below.'); }
      }}>Copy shopping checklist</Button>
      <Button size="sm" disabled={!!stageBlocked} onClick={stage}>Stage crafting experiment</Button>
      </div>
    </header>
    {!!targets.length && <>
      <div className="affix-target-summary">
        <div><small>Prefixes</small><strong>{plan.counts.prefix}/{capacity?.prefix ?? '?'}</strong></div>
        <div><small>Suffixes</small><strong>{plan.counts.suffix}/{capacity?.suffix ?? '?'}</strong></div>
        <div><small>Target ilvl B</small><strong>{level}</strong></div>
        <div><small>Known minimum ilvl</small><strong>{plan.minimumLevel ?? '—'}</strong></div>
      </div>
      <p className="affix-target-result" role="status" data-blocked={plan.blockers > 0}>
        {plan.blockers ? plan.blockers + ' of ' + targets.length + ' targets blocked by available evidence.'
          : capacity ? 'No conflicts in the linked affix, level and ordinary Rare-capacity checks.'
          : 'No linked affix or level conflict found. Capacity remains unavailable.'}
      </p>
      {!capacity && <p className="item-scout-help">Canonical crafting capacity is unavailable for this base.</p>}
      <div className="affix-target-rows">
        {plan.rows.map(({ target, entry, mod, blockers }) => <article className="affix-target-row" key={targetKey(target)} data-blocked={blockers.length > 0}>
          <div><strong>{mod?.name || target.id}</strong><small>{target.side} · {target.family} · minimum ilvl {entry?.link.requiredItemLevel ?? '—'}</small>
            <p>{mod?.text || 'Source modifier wording unavailable'}</p>
            {!!blockers.length && <ul>{blockers.map((blocker, index) => <li key={index}>{blocker}</li>)}</ul>}
          </div>
          <Button size="xs" variant="ghost" aria-label={'Remove ' + (mod?.name || target.id) + ' from plan'} onClick={() => onRemove(target)}>Remove</Button>
        </article>)}
      </div>
      <div className="item-scout-actions">
        <Button size="xs" variant="ghost" aria-expanded={showChecklist} onClick={() => setShowChecklist(!showChecklist)}>{showChecklist ? 'Hide checklist' : 'Show checklist text'}</Button>
        {copyStatus && <small role="status">{copyStatus}</small>}
      </div>
      {showChecklist && <textarea aria-label="Shopping checklist" className="affix-target-checklist" readOnly value={checklist} rows={7} onFocus={event => event.target.select()}/>}
    </>}
    {!targets.length && <p className="item-scout-help">No targets marked. Choose any tier in a prefix or suffix family to start planning.</p>}
    {!!targets.length && <p className="item-scout-help" role="status">{stageBlocked || 'Stages the base and exact tier targets for review in the Simulation Lab. The existing workshop session remains available.'}</p>}
    {stageError && <p role="alert" className="item-scout-help">{stageError}</p>}
    {warning && <p role="status" className="item-scout-help">{warning}</p>}
    <small className="item-scout-help">Ordinary Rare affixes only. Exact source IDs and exclusion groups are checked; conditional restrictions and crafting outcomes need separate validation.</small>
  </section>;
}
