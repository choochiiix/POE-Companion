import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ComparisonStatus, fmt, useCalculationData } from '../Comparison';
import { shift } from '../evaluation';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { InteractionChecks, useProtection } from '../discovery/InteractionChecks';
import { ModifierTable } from '../gear-board/ModifierTable';
import { IncomingItem } from './IncomingItem';
import { activeSet } from '../item-vault/loadouts';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import type { VaultEntry } from '../item-vault/model';
import { poe2Patch, poe2SnapshotVersion } from '../platform';
import { openTool } from '../tools';
import { goalKeys, goalLabels, isResistance, saveGoals, useGoals, type Goals } from './goals';
import { preferredDecision, compareAllWithProtection, decisionWarnings, previewDecision, requiredRolls, type Decision } from './compare';
import { resistanceRollThreshold } from './roll-threshold';
import { pinPlan } from './plan';
import { decisionHeadline, slotLabel as label, stat, SwapOverview, type SwapSource } from './SwapOverview';
import { parsePenalty, penaltyText } from './penalty';
import './decisions.css';

const labels = { met: 'Meets goal', miss: 'Misses goal', unknown: 'Need more information' };
export function describeRolls(rolls: Goals) {
  return goalKeys.filter(key => rolls[key]).map(key =>
    '+' + stat(key, rolls[key]!) + ' ' + goalLabels[key]).join(' · ');
}

export function GoalEditor({ life, inline }: { life?: number | null; inline?: boolean }) {
  const { id } = useLab();
  const { goals, warning } = useGoals(id);
  const [message, report] = useState('');
  const fields = <>
    <p>{inline ? 'Set minimums for this build. Clear a field to skip it.' :
      'Enter a minimum for each stat you want to keep. Clear a field to skip it.'}</p>
    <div className="decision-fields">
      {goalKeys.map(key => <label key={key}>{goalLabels[key]}{isResistance(key) ? ' (%)' : ''}
        <Input type="number" min={0} max={1_000_000} step={1} value={goals[key] ?? ''} placeholder="Off"
          onChange={event => {
            const next = { ...goals };
            if (event.target.value === '') delete next[key];
            else next[key] = event.target.valueAsNumber;
            try { saveGoals(id, next); report(''); } catch (error) { report(String(error)); }
          }}/>
      </label>)}
    </div>
    {life != null && <Button size="sm" variant="outline" onClick={() => saveGoals(id, { ...goals, life: Math.floor(life) + 1 })}>
      Increase Life above {fmt(life)}
    </Button>}
    {(warning || message) && <p role="status">{message || warning}</p>}
  </>;
  return inline ? fields : <details className="decision-goals">
    <summary>Pin goals for this build · {Object.keys(goals).length}</summary>
    {fields}
  </details>;
}

export function ComparisonLoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return <div className="swap-warning swap-load-error">
    <p role="alert">Character changes unavailable. The item rolls are still shown.</p>
    <Button size="sm" variant="outline" onClick={onRetry}>Retry calculation</Button>
    <details><summary>Load error</summary><p>{error}</p></details>
  </div>;
}

export function RequirementTable({ before, after, requirements, vaultSlot, candidateName, pastedSlot }: {
  before: Poe2ItemRecord | null;
  after: Poe2ItemRecord;
  requirements?: Decision['requirements'];
  vaultSlot?: string;
  candidateName?: string;
  pastedSlot?: string;
}) {
  return <div tabIndex={0} role="region" aria-label={(vaultSlot ? vaultSlot + " " : pastedSlot ? pastedSlot + " pasted " : "") + "item requirements"} className={vaultSlot ? 'gear-swap-table' : 'clipboard-comparison-table'}>
    <table className={vaultSlot ? undefined : 'swap-rolls'} data-replacement={!vaultSlot}
      aria-label={vaultSlot ? "Requirements for " + (candidateName ?? after.name) : pastedSlot ? "Equipped and pasted item requirements" : "Item requirements"}>
    <thead><tr>
      <th scope="col">{vaultSlot ? 'Item requirement' : 'Requirement'}</th>
      <th scope="col" data-selected={!vaultSlot}>{vaultSlot ? 'Current · ' + vaultSlot : before ? 'Equipped' : 'Empty'}</th>
      <th scope="col" className={vaultSlot ? undefined : 'swap-new'}>{vaultSlot ? 'Vault' : 'New'}</th>
    </tr></thead>
    <tbody>{(['level', 'strength', 'dexterity', 'intelligence'] as const).map(key => {
      const current = requirements?.before?.[key] ?? before?.requirements?.[key];
      const incoming = requirements?.after?.[key] ?? after.requirements?.[key];
      return <tr key={key}><th scope="row">{key}</th>
        <td data-selected={!vaultSlot}>{typeof current === 'number' ? current : '—'}</td>
        <td className={vaultSlot ? undefined : 'swap-new'}>{typeof incoming === 'number' ? incoming : '—'}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

export function usePenaltyInput() {
  const { encounter, setEncounter } = useLab();
  // A new encounter (including a preset applied elsewhere) supersedes local edits.
  const [draft, setDraft] = useState<{ encounter: typeof encounter; text: string }>();
  const text = penaltyText(encounter, draft);
  function edit(text: string) {
    const penalty = parsePenalty(text);
    const next = penalty === null ? encounter : { ...encounter, penalty };
    setDraft({ encounter: next, text });
    if (next !== encounter) setEncounter(next);
  }
  return { text, edit, incomplete: parsePenalty(text) === null };
}

type CompareProps = {
  preview?: ReactNode;
  penaltyInput?: ReturnType<typeof usePenaltyInput>;
  item: Poe2ItemRecord;
  entry?: VaultEntry;
  onNavigate?: () => void;
  onChoose?: (slot: Poe2EquipmentSlot) => void;
  destination?: string;
  open?: boolean;
  overview?: SwapSource;
  canSave?: boolean;
  // Paste has already evaluated this exact candidate for the same build and encounter.
  comparison?: Decision[];
};
export function CompareSlots({ open = false, penaltyInput, preview, ...props }: CompareProps) {
  const [visible, show] = useState(open);
  const localPenalty = usePenaltyInput();
  const penalty = penaltyInput ?? localPenalty;
  const columns = <Columns {...props} penalty={penalty}/>;
  if (props.overview) return columns;
  return <>
    {!penalty.incomplete && preview}
    <details className="decision-box" open={visible} onToggle={event => show(event.currentTarget.open)}>
      <summary>Compare all slots</summary>
      {visible && columns}
    </details>
  </>;
}
function Columns({ comparison, overview, item, entry, onNavigate, onChoose, destination, canSave = true, penalty }:
  CompareProps & { penalty: ReturnType<typeof usePenaltyInput> }) {
  const lab = useLab();
  const vault = useItemVault();
  const [editingGoals, setEditingGoals] = useState(false);
  const { data, error, retry } = useCalculationData();
  const { goals, warning } = useGoals(lab.id);
  const [selected, choose] = useState<Poe2EquipmentSlot>();
  const [message, report] = useState('');
  const goalSignature = JSON.stringify(goals);
  const { protectedNow } = useProtection(lab.id);
  const decisions = useMemo(() => comparison ?? (data ?
    compareAllWithProtection(lab.build, item, data, lab.encounter, goals, protectedNow) : []),
    [comparison, lab.build, lab.encounter, data, goalSignature, item, protectedNow]);
  const rows = overview ? decisions.map(previewDecision) : decisions;
  const active = preferredDecision(rows, destination || selected);
  // Enumerating legal rolls performs full evaluations. Keep it off the
  // common item-selection path until the player asks for this detail.
  const [checkRolls, setCheckRolls] = useState(false);
  const rollThresholds = useMemo(() => !penalty.incomplete && checkRolls && data && active && !active.requirements?.warning ? (['fire', 'cold', 'lightning', 'chaos'] as const)
    .flatMap(key => {
      const threshold = resistanceRollThreshold(lab.build, item, active.slot, key, data, lab.encounter,
        goals, protectedNow);
      return threshold ? [threshold] : [];
    }) : [], [penalty.incomplete, checkRolls, data, active?.requirements?.warning, active?.slot, item, lab.build, lab.encounter, goalSignature, protectedNow]);
  useEffect(() => {
    if (active && active.slot !== destination) onChoose?.(active.slot);
  }, [active?.slot, destination, onChoose]);
  const name = lab.entries.find(row => row.id === lab.id)?.name ?? 'Current character';
  const set = activeSet(lab.build);
  const changed = entry && (vault.status === 'conflict' ||
    !vault.entries.some(current => current.id === entry.id && current.updatedAt === entry.updatedAt));
  // The Vault and equipped item still have readable rolls if e.g. the local skill data failed.
  if (!data && error && entry && overview) {
    const selectedSlot = EQUIPMENT_SLOTS.find(row => row.key === destination);
    if (selectedSlot) {
      const { key, label: slotName } = selectedSlot;
      const before = getEquippedItem(lab.build, key, set);
      return <div className="decision-body">
        <section className="swap-overview" aria-label="Item comparison">
          <IncomingItem source={overview} ring={key.startsWith('ring-')}/>
          <div className="swap-impact">
            <ComparisonLoadError error={error} onRetry={retry}/>
            <div className="swap-after"><strong>Item modifiers · {slotName}</strong></div>
            <ModifierTable slots={[{ key, label: slotName, item: before }]} active={key} candidate={item}/>
            <RequirementTable before={before} after={item} vaultSlot={slotName}/>
          </div>
        </section>
        <div className="swap-drawers">{overview.evidence}</div>
      </div>;
    }
  }
  if (!data) return <p role="status">{error || 'Loading local equipment, skills, passives and campaign data…'}</p>;
  if (!active) return <p role="status">No verified destination on this character. Check the base and available slots.</p>;
  const first = rows.find(row => row.checks.length);
  const passed = rows.filter(row => row.status === 'met');
  const otherGoalsWithoutDps = passed.filter(row => row !== active && !row.damage);
  function transfer(row: Decision, destination?: 'scout' | 'craft') {
    try {
      if (changed) throw Error('Review the changed Vault copy before continuing.');
      if (!row.build || !item.baseId || !Number.isInteger(item.itemLevel)) throw Error('Paste full item text including item level.');
      const temporary = pinPlan({
        name, buildId: lab.id, slot: row.slot, goals, item, rolls: requiredRolls(row),
        baseId: item.baseId, itemLevel: Number(item.itemLevel), snapshot: poe2SnapshotVersion, set,
        encounter: lab.encounter, protectInteractions: protectedNow,
        ...(entry && { vaultId: entry.id, vaultRevision: entry.updatedAt }),
      }, lab.build);
      report(temporary ? 'Plan saved for this session only.' : 'Plan saved for ' + name + ' · ' + label(row.slot) + '.');
      if (destination) { onNavigate?.(); openTool(destination === 'craft' ? 'craftGoal' : destination); }
    } catch (error) { report(String(error)); }
  }
  function tryCopy() {
    try {
      if (changed || !active.build) return;
      if (lab.create((name + ' · ' + label(active.slot) + ' trial').slice(0, 200), active.build, true)) {
        onNavigate?.();
        openTool('overview');
      } else report('Could not create a trial. Check Build Lab storage.');
    } catch (error) { report(String(error)); }
  }
  function selectSlot(slot: Poe2EquipmentSlot) {
    choose(slot);
    onChoose?.(slot);
    report('');
  }
  const planRow = decisions.find(row => row.slot === active.slot) ?? active;
  const minimum = describeRolls(requiredRolls(planRow));
  const trial = <Button size="sm" variant={overview ? 'default' : 'outline'} disabled={changed || !active.build}
    title={'Create a separate build with this item in ' + label(active.slot)} onClick={tryCopy}>Try on a copy</Button>;
  const plan = <Button size="sm" variant={overview ? 'outline' : 'default'} disabled={changed || !active.build}
    onClick={() => transfer(planRow)}>Save item plan</Button>;
  const actions = <>
    {!active.build && <p role="alert">{active.reasons[0] || 'Resolve the item before creating a trial.'}</p>}
    {changed && <p role="alert">This Vault copy has changed. Reopen it to review the current rolls.</p>}
    <div className="decision-actions">
      {overview ? <>{trial}{plan}</> : <>{plan}{trial}</>}
      <Button size="sm" variant={overview ? 'ghost' : 'outline'} disabled={changed || !active.build} onClick={() => transfer(planRow, 'scout')}>Find a matching item</Button>
      <Button size="sm" variant={overview ? 'ghost' : 'outline'} disabled={changed || !active.build} onClick={() => transfer(planRow, 'craft')}>Draft a craft</Button>
      {canSave && !entry && <Button size="sm" variant="outline" onClick={() => {
        const result = vault.create({ item, status: 'reference', warnings: ['Compared item · original rolls retained for review.'] },
          'equipped', String(item.name ?? 'Comparison item').slice(0, 120));
        report(result.ok ? 'Saved to Vault.' : result.error);
      }}>Save to Vault</Button>}
    </div>
    {message && <p role="status">{message}</p>}
  </>;
  const penaltyField = <label>Campaign penalty (%)
    <Input type="text" value={penalty.text} aria-invalid={penalty.incomplete} autoFocus={editingGoals}
      onChange={event => { penalty.edit(event.target.value); report(''); setCheckRolls(false); }}/>
  </label>;
  const invalid = <p role="alert">Enter a campaign penalty from -200 to 0 to resume comparison.</p>;
  const status = <ComparisonStatus message={penalty.incomplete || changed ? '' :
    [entry?.label ?? item.name, decisionHeadline(active), !active.damage && 'Hit DPS unavailable. ' + active.damageReason].filter(Boolean).join('. ')}/>;
  const noGoals = (row: Decision) => !row.checks.length && !row.blocker && !!row.impact?.length;
  const summary = rows.every(noGoals) ? 'Comparing character stats without pinned goals.' :
    passed.length ? passed.map(row => label(row.slot)).join(' and ') +
    (passed.length === 1 ? ' meets' : ' meet') + ' every selected goal.' :
    rows.every(row => row.status === 'miss') ? 'No destination meets every goal.' : 'Some checks need more information.';
  // The comparison already shows each goal gap. Keep non-goal checks and source
  // warnings in the disclosure, including those for the other destinations.
  const reasons = rows.map(row =>
    <div key={row.slot} className="decision-reasons" data-result={row.status}>
      <strong>{label(row.slot)} · {noGoals(row) ? 'No pinned goals' : labels[row.status]}</strong>
      {row.removed && <p>Also removes {row.removed} from the off hand.</p>}
      {(overview ? decisionWarnings(row) : row.reasons).map((reason, i) => <p key={i}>{reason}</p>)}
      {row.build && <InteractionChecks build={row.build} buildId={lab.id}/>}
    </div>);
  const damage = <details><summary>{overview ? 'Hit DPS' : 'Hit DPS · separate evidence'}</summary>
      {rows.map(row => <p key={row.slot}>{label(row.slot)} · {row.damage ?
        fmt(row.damage.before) + ' → ' + fmt(row.damage.after) : row.damageReason ?? 'Unavailable'}</p>)}
    </details>;
  const legalRolls = <details className="roll-thresholds" open={checkRolls} onToggle={event => setCheckRolls(event.currentTarget.open)}>
      <summary>{overview ? 'Legal resistance rolls' : 'Check legal resistance rolls against every goal'}</summary>
      {active.requirements?.warning ? <p>Resolve item requirements before checking legal rolls.</p> : checkRolls && !rollThresholds.length && <p>No exact bounded tier can be verified for this item and its selected goals.</p>}
      {rollThresholds.map(result => {
        const name = result.key[0]!.toUpperCase() + result.key.slice(1);
        const adjacent = result.adjacentFail?.checks.find(row => row.key === result.key);
        return <article key={result.key} data-result={result.threshold === undefined ? 'miss' : 'met'}>
          {result.threshold === undefined ? <>
            <strong>No legal {name} roll reaches every pinned goal.</strong>
            <small>Checked every integer roll from {result.minimum}% to {result.maximum}% through a full build evaluation.</small>
          </> : <>
            <strong>Smallest legal {name} roll that meets every goal: +{result.threshold}%.</strong>
            {adjacent && <small>Adjacent +{result.threshold - 1}% gives {adjacent.status === 'miss' ? 'a goal miss' : 'an unavailable comparison'}{adjacent.value === null ? '' : ' at ' + stat(result.key, adjacent.value)}.</small>}
            {result.capNote && <small>{result.capNote}</small>}
            <small>All {result.trials.length} legal integer rolls in this tier were evaluated{result.nonMonotone ? '. Higher rolls can change the verdict again.' : '.'}</small>
          </>}
        </article>;
      })}
    </details>;
  if (overview) return <div className="decision-body">
    {warning && <p role="status">{warning}</p>}
    {status}
    <SwapOverview suspended={penalty.incomplete ? invalid : null} source={overview} rows={rows} active={active} items={data.items}
      summary={summary} onEditGoals={() => setEditingGoals(value => !value)} onChoose={selectSlot}
      controls={<>{penaltyField}<GoalEditor life={first?.baselineLife}/></>}
      editor={editingGoals && <div className="swap-editor">
        {penaltyField}
        <GoalEditor inline life={first?.baselineLife}/>
      </div>}>
      {actions}
    </SwapOverview>
    {!penalty.incomplete && <div className="swap-drawers">
      <details>
        <summary>Build checks</summary>
        <p>PoE2 {poe2Patch} · Independent engine · Partial coverage</p>
        <div className="decision-by-slot">{reasons}</div>
      </details>
      {damage}
      {legalRolls}
      <details className={entry ? undefined : 'clipboard-requirement-diff'}>
        <summary>Requirements</summary>
        <RequirementTable before={getEquippedItem(lab.build, active.slot, set)} after={item}
          requirements={active.requirements} pastedSlot={label(active.slot)} vaultSlot={entry && label(active.slot)}/>
      </details>
      {overview.evidence}
    </div>}
  </div>;

  return <div className="decision-body">
    {status}
    {!penalty.incomplete && <section className="decision-outcome" data-result={active.status}>
      <div>
        <small>COMPARISON · {label(active.slot)} · SET {set}</small>
        <h4>{decisionHeadline(active)}</h4>
        {active.blocker && <p role="alert">{active.reasons[0]}</p>}
      </div>
      {passed.length > 1 && active.status === 'met' && <small>{passed.length} destinations meet every selected goal.</small>}
    </section>}
    <div className="decision-context">
      <strong>{name} · Set {set}</strong>
      <small>PoE2 {poe2Patch} · Independent engine · Partial coverage</small>
      {penaltyField}
    </div>
    <GoalEditor life={first?.baselineLife}/>
    {warning && <p role="status">{warning}</p>}
    {penalty.incomplete ? invalid : <>
    <strong className="decision-summary">{summary}</strong>
    {first && <div className="decision-scroll" tabIndex={0} role="region" aria-label="Slot results">
      <table aria-label="Goals by equipment slot"><thead><tr><th scope="col">Goal</th><th scope="col">Current</th>{rows.map(row =>
        <th scope="col" key={row.slot} data-selected={active.slot === row.slot}>{label(row.slot)}<small>{getEquippedItem(lab.build, row.slot, set)?.name ?? 'Empty'}</small></th>)}</tr></thead>
        <tbody>{first.checks.map(c => <tr key={c.key}>
          <th scope="row">{goalLabels[c.key]}<small>≥ {stat(c.key, c.goal)}</small></th>
          <td>{stat(c.key, c.before)}</td>
          {rows.map(row => {
            const check = row.checks.find(cell => cell.key === c.key);
            const delta = check && shift(check.before, check.value)?.delta;
            return <td key={row.slot} data-selected={active.slot === row.slot} data-result={check?.status}>
              <b>{stat(c.key, check?.value ?? null)}</b>{delta !== undefined ? ' (' + (delta > 0 ? '+' : '') + fmt(delta) + (isResistance(c.key) ? ' pp)' : ')') : ''}
              <small>{labels[check?.status ?? 'unknown']}</small>
              {check?.maximum !== undefined && <small>{check.uncapped}% uncapped · {check.maximum}% max</small>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>}
    {reasons}
    {damage}
    <label>Plan destination<SpringSelect value={active.slot}
      onChange={event => selectSlot(event.target.value as Poe2EquipmentSlot)}>{rows.map(row => <option key={row.slot} value={row.slot}>{label(row.slot)}</option>)}</SpringSelect></label>
    {minimum && <p><strong>Replacement minimum · {minimum}</strong>
      <br/>Search estimate for this setup. Recheck every goal with the actual rolls.</p>}
    {legalRolls}
    {actions}
    </>}
  </div>;
}
