import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ComparisonStatus, fmt, useCalculationData } from '../Comparison';
import { shift } from '../evaluation';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { InteractionChecks, useProtection } from '../discovery/InteractionChecks';
import { activeSet } from '../item-vault/loadouts';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import type { VaultEntry } from '../item-vault/model';
import { poe2Patch, poe2SnapshotVersion } from '../platform';
import { openTool } from '../tools';
import { goalKeys, goalLabels, isResistance, saveGoals, useGoals, type Goals, type GoalKey } from './goals';
import { preferredDecision, compareAllWithProtection, requiredRolls, type Decision } from './compare';
import { resistanceRollThreshold } from './roll-threshold';
import { pinPlan } from './plan';
import { parsePenalty, penaltyText } from './penalty';
import './decisions.css';

const labels = { met: 'Meets goal', miss: 'Misses goal', unknown: 'Need more information' };
const label = (slot: string) => EQUIPMENT_SLOTS.find(row => row.key === slot)?.label;
const stat = (key: GoalKey, n: number | null) => n === null ? '—' : fmt(n) + (isResistance(key) ? '%' : '');
export function decisionHeadline(decision: Decision) {
  const name = label(decision.slot);
  if (decision.blocker === 'interaction') return name + ' breaks a protected interaction';
  if (decision.blocker === 'requirements') return name + ' needs a requirements check';
  if (decision.status === 'met') return name + ' meets your goals';
  const miss = decision.checks.find(check => check.status === 'miss');
  if (miss?.value != null) {
    const short = Math.ceil(miss.goal - miss.value);
    return name + ' leaves ' + goalLabels[miss.key] + ' ' + short +
      (isResistance(miss.key) ? ' points short' : ' short');
  }
  return name + ' needs more information';
}

export function describeRolls(rolls: Goals) {
  return goalKeys.filter(key => rolls[key]).map(key =>
    '+' + stat(key, rolls[key]!) + ' ' + goalLabels[key]).join(' · ');
}

export function GoalEditor({ life }: { life?: number | null }) {
  const { id } = useLab();
  const { goals, warning } = useGoals(id);
  const [message, report] = useState('');
  return <details className="decision-goals">
    <summary>Pin goals for this build · {Object.keys(goals).length}</summary>
    <p>Enter a minimum for each stat you want to keep. Clear a field to skip it.</p>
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
  </details>;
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
  canSave?: boolean;
  // Paste has already evaluated this exact candidate for the same build and encounter.
  comparison?: Decision[];
};
export function CompareSlots({ open = false, penaltyInput, preview, ...props }: CompareProps) {
  const [visible, show] = useState(open);
  const localPenalty = usePenaltyInput();
  const penalty = penaltyInput ?? localPenalty;
  const columns = <Columns {...props} penalty={penalty}/>;
  if (props.comparison) return columns;
  return <>
    {!penalty.incomplete && preview}
    <details className="decision-box" open={visible} onToggle={event => show(event.currentTarget.open)}>
      <summary>Compare all slots</summary>
      {visible && columns}
    </details>
  </>;
}
function Columns({ comparison, item, entry, onNavigate, onChoose, destination, canSave = true, penalty }:
  CompareProps & { penalty: ReturnType<typeof usePenaltyInput> }) {
  const lab = useLab();
  const vault = useItemVault();
  const { data, error } = useCalculationData();
  const { goals, warning } = useGoals(lab.id);
  const [selected, choose] = useState<Poe2EquipmentSlot>();
  const [message, report] = useState('');
  const goalSignature = JSON.stringify(goals);
  const { protectedNow } = useProtection(lab.id);
  const rows = useMemo(() => comparison ?? (data ?
    compareAllWithProtection(lab.build, item, data, lab.encounter, goals, protectedNow) : []),
    [comparison, lab.build, lab.encounter, data, goalSignature, item, protectedNow]);
  const active = preferredDecision(rows, destination || selected);
  // Enumerating legal rolls performs full evaluations. Keep it off the
  // common item-selection path until the player asks for this detail.
  const [checkRolls, setCheckRolls] = useState(false);
  const rollThresholds = useMemo(() => !penalty.incomplete && checkRolls && data && active ? (['fire', 'cold', 'lightning', 'chaos'] as const)
    .flatMap(key => {
      const threshold = resistanceRollThreshold(lab.build, item, active.slot, key, data, lab.encounter,
        goals, protectedNow);
      return threshold ? [threshold] : [];
    }) : [], [penalty.incomplete, checkRolls, data, active?.slot, item, lab.build, lab.encounter, goalSignature, protectedNow]);
  useEffect(() => {
    if (active && active.slot !== destination) onChoose?.(active.slot);
  }, [active?.slot, destination, onChoose]);
  const name = lab.entries.find(row => row.id === lab.id)?.name ?? 'Current character';
  const set = activeSet(lab.build);
  const changed = entry && (vault.status === 'conflict' ||
    !vault.entries.some(current => current.id === entry.id && current.updatedAt === entry.updatedAt));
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
  const actions = !penalty.incomplete && <>
    {!active.build && <p role="alert">{active.reasons[0] || 'Resolve the item before creating a trial.'}</p>}
    {changed && <p role="alert">This Vault copy has changed. Reopen it to review the current rolls.</p>}
    <div className="decision-actions">
      <Button size="sm" disabled={changed || !active.build} onClick={() => transfer(active)}>Save item plan</Button>
      <Button size="sm" variant="outline" disabled={changed || !active.build} onClick={tryCopy}>Try on a copy</Button>
      <Button size="sm" variant="outline" disabled={changed || !active.build} onClick={() => transfer(active, 'scout')}>Find a matching item</Button>
      <Button size="sm" variant="outline" disabled={changed || !active.build} onClick={() => transfer(active, 'craft')}>Draft a craft</Button>
      {canSave && !entry && <Button size="sm" variant="outline" onClick={() => {
        const result = vault.create({ item, status: 'reference', warnings: ['Compared item · original rolls retained for review.'] },
          'equipped', String(item.name ?? 'Comparison item').slice(0, 120));
        report(result.ok ? 'Saved to Vault.' : result.error);
      }}>Save to Vault</Button>}
    </div>
    {message && <p role="status">{message}</p>}
  </>;
  const context = <>
    {!comparison && <ComparisonStatus message={penalty.incomplete || changed ? '' :
      [entry?.label ?? item.name, decisionHeadline(active), active.status === 'met' && !active.damage && 'Hit DPS unavailable'].filter(Boolean).join('. ')}/>}
    {!comparison && !penalty.incomplete && <section className="decision-outcome" data-result={active.status}>
      <div>
        <small>COMPARISON · {label(active.slot)} · SET {set}</small>
        <h4>{decisionHeadline(active)}</h4>
        {active.status === 'met' && !active.damage && <small>Hit DPS unavailable. {active.damageReason}</small>}
        {active.blocker && <p>{active.reasons[0]}</p>}
      </div>
      {passed.length > 1 && active.status === 'met' && <small>{passed.length} destinations meet every selected goal.</small>}
    </section>}
    <div className="decision-context">
      <strong>{name} · Set {set}</strong>
      <small>PoE2 {poe2Patch} · Independent engine · Partial coverage</small>
      <label>Campaign penalty (%)
        <Input type="text" aria-invalid={penalty.incomplete} value={penalty.text}
          onChange={event => { penalty.edit(event.target.value); report(''); setCheckRolls(false); }}/>
      </label>
    </div>
    {penalty.incomplete && <p role="alert">Enter a campaign penalty from −200 to 0 to resume comparison.</p>}
  </>;
  const results = !penalty.incomplete && <>
    <GoalEditor life={first?.baselineLife}/>
    {warning && <p role="status">{warning}</p>}
    <strong className="decision-summary">{passed.length ? passed.map(row => label(row.slot)).join(' and ') +
      (passed.length === 1 ? ' meets' : ' meet') + ' every selected goal.' :
      rows.every(row => row.status === 'miss') ? 'No destination meets every goal.' : 'Some checks need more information.'}</strong>
    {otherGoalsWithoutDps.length > 0 && <small>Hit DPS unavailable for {otherGoalsWithoutDps.map(row => label(row.slot)).join(' and ')}.</small>}
    {first && <div className="decision-scroll" tabIndex={0} role="region" aria-label="Slot results">
      <table aria-label="Goals by equipment slot"><thead><tr><th scope="col">Goal</th><th scope="col">Current</th>{rows.map(row =>
        <th key={row.slot} scope="col">{label(row.slot)}<small>{getEquippedItem(lab.build, row.slot, set)?.name ?? 'Empty'}</small></th>)}</tr></thead>
        <tbody>{first.checks.map(c => <tr key={c.key}>
          <th scope="row">{goalLabels[c.key]}<small>≥ {stat(c.key, c.goal)}</small></th>
          <td>{stat(c.key, c.before)}</td>
          {rows.map(row => {
            const check = row.checks.find(cell => cell.key === c.key);
            const delta = check && shift(check.before, check.value, isResistance(c.key))?.delta;
            return <td key={row.slot} data-result={check?.status}>
              <b>{stat(c.key, check?.value ?? null)}</b>{delta !== undefined && Number.isFinite(delta) ? ' (' + (delta > 0 ? '+' : '') + fmt(delta) + (isResistance(c.key) ? ' pp)' : ')') : ''}
              <small>{labels[check?.status ?? 'unknown']}</small>
              {check?.maximum !== undefined && <small>{check.uncapped}% uncapped · {check.maximum}% max</small>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>}
    {rows.map(row => <div key={row.slot} className="decision-reasons" data-result={row.status}>
      <strong>{label(row.slot)} · {labels[row.status]}</strong>
      {row.removed && <p>Also removes {row.removed} from the off hand.</p>}
      {row.reasons.map((reason, i) => <p key={i}>{reason}</p>)}
      {row.build && <InteractionChecks build={row.build} buildId={lab.id}/>}
    </div>)}
    <details><summary>Hit DPS · separate evidence</summary>
      {rows.map(row => <p key={row.slot}>{label(row.slot)} · {row.damage ?
        fmt(row.damage.before) + ' → ' + fmt(row.damage.after) : row.damageReason ?? 'Unavailable'}</p>)}
    </details>
    {!comparison && <label>Plan destination<SpringSelect value={active.slot} onChange={event => {
      const slot = event.target.value as Poe2EquipmentSlot;
      choose(slot); onChoose?.(slot); report('');
    }}>{rows.map(row => <option key={row.slot} value={row.slot}>{label(row.slot)}</option>)}</SpringSelect></label>}
    {describeRolls(requiredRolls(active)) && <p><strong>Replacement minimum · {describeRolls(requiredRolls(active))}</strong>
      <br/>Search estimate for this setup. Recheck every goal with the actual rolls.</p>}
    <details className="roll-thresholds" open={checkRolls} onToggle={event => setCheckRolls(event.currentTarget.open)}>
      <summary>Check legal resistance rolls against every goal</summary>
      {checkRolls && !rollThresholds.length && <p>No exact bounded tier can be verified for this item and its selected goals.</p>}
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
            <small>All {result.trials.length} legal integer rolls in this tier were evaluated{result.nonMonotone ? '; later rolls change the verdict again, so inspect the full sequence.' : '.'}</small>
          </>}
        </article>;
      })}
    </details>
  </>;
  const detail = <>{context}{results}</>;
  return <div className="decision-body">
    {comparison ? <>{actions}<details className="decision-box"><summary>Compare all slots</summary>{detail}</details></> :
      <>{detail}{actions}</>}
  </div>;
}
