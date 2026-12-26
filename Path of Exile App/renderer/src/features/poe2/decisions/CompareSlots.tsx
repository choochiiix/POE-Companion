import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { fmt, useCalculationData } from '../Comparison';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { InteractionChecks } from '../discovery/InteractionChecks';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import type { VaultEntry } from '../item-vault/model';
import { poe2Patch, poe2SnapshotVersion } from '../platform';
import { openTool } from '../tools';
import { goalKeys, goalLabels, isResistance, saveGoals, useGoals, type Goals, type GoalKey } from './goals';
import { compareAll, requiredRolls, type Decision } from './compare';
import { pinPlan } from './plan';
import './decisions.css';

const labels = { met: 'Meets goal', miss: 'Misses goal', unknown: 'Need more information' };
const label = (slot: string) => EQUIPMENT_SLOTS.find(row => row.key === slot)?.label;
const stat = (key: GoalKey, n: number | null) => n === null ? '—' : fmt(n) + (isResistance(key) ? '%' : '');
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

type CompareProps = {
  item: Poe2ItemRecord;
  entry?: VaultEntry;
  onNavigate?: () => void;
  onChoose?: (slot: Poe2EquipmentSlot) => void;
  destination?: string;
  open?: boolean;
  canSave?: boolean;
};
export function CompareSlots({ open = false, ...props }: CompareProps) {
  const [visible, show] = useState(open);
  return <details className="decision-box" open={visible} onToggle={event => show(event.currentTarget.open)}>
    <summary>Compare all slots</summary>
    {visible && <Columns {...props}/>}
  </details>;
}
function Columns({ item, entry, onNavigate, onChoose, destination, canSave = true }: CompareProps) {
  const lab = useLab();
  const vault = useItemVault();
  const { data, error } = useCalculationData();
  const { goals, warning } = useGoals(lab.id);
  const [selected, choose] = useState<Poe2EquipmentSlot>();
  const [message, report] = useState('');
  const goalSignature = JSON.stringify(goals);
  const rows = useMemo(() => data ? compareAll(lab.build, item, data, lab.encounter, goals) : [],
    [lab.build, lab.encounter, data, goalSignature, item]);
  const active = rows.find(row => row.slot === (destination || selected)) ?? rows.find(row => row.status === 'met') ??
    rows.filter(row => row.status === 'miss').sort((a, b) =>
      a.checks.filter(c => c.status === 'miss').length - b.checks.filter(c => c.status === 'miss').length)[0] ?? rows[0];
  useEffect(() => {
    if (active && active.slot !== destination) onChoose?.(active.slot);
  }, [active?.slot, destination, onChoose]);
  const name = lab.entries.find(row => row.id === lab.id)?.name ?? 'Current character';
  const set = lab.build.weaponSet === 2 || lab.build.weaponSet === 3 ? lab.build.weaponSet : 1;
  if (!data) return <p role="status">{error || 'Loading local equipment, skills, passives and campaign data…'}</p>;
  if (!active) return <p role="status">No verified destination on this character. Check the base and available slots.</p>;
  const first = rows.find(row => row.checks.length);
  const passed = rows.filter(row => row.status === 'met');
  function transfer(row: Decision, destination?: 'scout' | 'craft') {
    try {
      if (!row.build || !item.baseId || !Number.isInteger(item.itemLevel)) throw Error('Paste full item text including item level.');
      const temporary = pinPlan({
        name, buildId: lab.id, slot: row.slot, goals, item, rolls: requiredRolls(row),
        baseId: item.baseId, itemLevel: Number(item.itemLevel), snapshot: poe2SnapshotVersion, set,
        encounter: lab.encounter, ...(entry && { vaultId: entry.id, vaultRevision: entry.updatedAt }),
      }, lab.build);
      report(temporary ? 'Plan saved for this session only.' : 'Plan saved for ' + name + ' · ' + label(row.slot) + '.');
      if (destination) { onNavigate?.(); openTool(destination === 'craft' ? 'craftGoal' : destination); }
    } catch (error) { report(String(error)); }
  }
  function tryCopy() {
    try {
      if (active.build && lab.create((name + ' · ' + label(active.slot) + ' trial').slice(0, 200), active.build, true)) {
        onNavigate?.();
        openTool('overview');
      }
    } catch (error) { report(String(error)); }
  }
  return <div className="decision-body">
    <div className="decision-context">
      <strong>{name} · Set {set}</strong>
      <small>PoE2 {poe2Patch} · Independent engine · Partial coverage</small>
      <label>Campaign penalty (%)
        <Input type="number" min={-200} max={0} value={lab.encounter.penalty}
          onChange={event => lab.setEncounter({ ...lab.encounter, penalty: Number(event.target.value) })}/>
      </label>
    </div>
    <GoalEditor life={first?.baselineLife}/>
    {warning && <p role="status">{warning}</p>}
    <strong aria-live="polite">{passed.length ? passed.map(row => label(row.slot)).join(' and ') +
      (passed.length === 1 ? ' meets' : ' meet') + ' every selected goal.' :
      rows.every(row => row.status === 'miss') ? 'No destination meets every goal.' : 'Some checks need more information.'}</strong>
    {first && <div className="decision-scroll" tabIndex={0} role="region" aria-label="Slot results">
      <table><thead><tr><th>Goal</th><th>Current</th>{rows.map(row =>
        <th key={row.slot}>{label(row.slot)}<small>{getEquippedItem(lab.build, row.slot, set)?.name ?? 'Empty'}</small></th>)}</tr></thead>
        <tbody>{first.checks.map(c => <tr key={c.key}>
          <th>{goalLabels[c.key]}<small>≥ {stat(c.key, c.goal)}</small></th>
          <td>{stat(c.key, c.before)}</td>
          {rows.map(row => {
            const check = row.checks.find(cell => cell.key === c.key);
            const delta = check && check.value !== null && check.before !== null ? check.value - check.before : null;
            return <td key={row.slot} data-result={check?.status}>
              <b>{stat(c.key, check?.value ?? null)}</b>{delta ? ' (' + (delta > 0 ? '+' : '') + fmt(delta) + ')' : ''}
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
    <label>Plan destination<SpringSelect value={active.slot} onChange={event => {
      const slot = event.target.value as Poe2EquipmentSlot;
      choose(slot); onChoose?.(slot); report('');
    }}>{rows.map(row => <option key={row.slot} value={row.slot}>{label(row.slot)}</option>)}</SpringSelect></label>
    {describeRolls(requiredRolls(active)) && <p><strong>Replacement minimum · {describeRolls(requiredRolls(active))}</strong>
      <br/>Search estimate for this setup. Recheck every goal with the actual rolls.</p>}
    <div className="decision-actions">
      <Button size="sm" disabled={!active.build} onClick={() => transfer(active)}>Save item plan</Button>
      <Button size="sm" variant="outline" disabled={!active.build} onClick={tryCopy}>Try on a copy</Button>
      <Button size="sm" variant="outline" disabled={!active.build} onClick={() => transfer(active, 'scout')}>Find a matching item</Button>
      <Button size="sm" variant="outline" disabled={!active.build} onClick={() => transfer(active, 'craft')}>Draft a craft</Button>
      {canSave && !entry && <Button size="sm" variant="outline" onClick={() => {
        const result = vault.create({ item, status: 'reference', warnings: ['Compared item · original rolls retained for review.'] },
          'equipped', String(item.name ?? 'Comparison item').slice(0, 120));
        report(result.ok ? 'Saved to Vault.' : result.error);
      }}>Save to Vault</Button>}
    </div>
    {message && <p role="status">{message}</p>}
  </div>;
}
