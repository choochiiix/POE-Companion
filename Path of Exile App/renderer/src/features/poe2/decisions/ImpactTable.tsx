import type { ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, Crosshair, Droplet, Flame, Gauge, Heart, Leaf, Shield, Skull,
  Snowflake, Sparkles, Sword, Zap,
} from '@/components/ui/icons';
import { fmt } from '../Comparison';
import type { Check, Decision } from './compare';
import { isResistance } from './goals';
import { impactLabels, type ImpactKey } from './impact';
import type { ImpactRow } from './impact-rows';

const icons: Record<ImpactKey, typeof Droplet> = {
  life: Heart, mana: Droplet, energyShield: Shield, spirit: Sparkles, armour: Shield,
  evasion: Leaf, strength: Sword, dexterity: Leaf, intelligence: Sparkles, accuracy: Crosshair,
  averageHit: Sword, hitDps: Gauge, fire: Flame, cold: Snowflake, lightning: Zap, chaos: Skull,
};

export function stat(key: ImpactKey, n: number | null) {
  return n === null ? '—' : fmt(n) + (isResistance(key) ? '%' : '');
}

export function shortfall(check: Check) {
  if (check.value === null) return 'Unavailable';
  const gap = Math.ceil(check.goal - check.value);
  return fmt(gap) + (isResistance(check.key) ? (gap === 1 ? ' point' : ' points') : '') + ' short';
}

function ImpactCell({ cell, selected, expanded }: {
  cell: ImpactRow['cells'][number]; selected: boolean; expanded: boolean;
}) {
  const { impact, check } = cell;
  const score = impact ?? check;
  if (!score || score.value === null) return <td className="swap-result" data-selected={selected}
    data-result="unknown"><small>Unavailable</small></td>;

  const { key, before, value, maximum, uncapped } = score;
  const delta = before === null ? null : value - before;
  const change = delta === 0 ? (isResistance(key) ? '0 pp' : '0') : delta ? (Math.abs(delta) < .005 ? (delta > 0 ? '+<0.01' : '−<0.01') :
    (delta > 0 ? '+' : '') + fmt(delta)) + (isResistance(key) ? ' pp' : '') : '—';
  const trend = !delta ? 'same' : delta > 0 ? 'gain' : 'loss';
  const Arrow = trend === 'gain' ? ArrowUp : ArrowDown;
  const progress = check && check.goal > 0 ? Math.min(1, Math.max(0, value / check.goal)) : null;
  const capChanged = impact && maximum !== impact.beforeMaximum;
  const reserveChanged = impact && !delta && uncapped !== impact.beforeUncapped;
  return <td className="swap-result" data-selected={selected} data-result={check?.status ?? trend}>
    <div className="swap-reading">
      <b>{stat(key, value)}</b>
      <div className="swap-progress">
        <div className="swap-figures">
          <span className="swap-change" data-trend={trend}
            title={isResistance(key) ? 'Change in percentage points' : 'Change from current'}>
            <span className="sr-only">Change </span>
            {delta != null && delta !== 0 && !check && <Arrow size={14} aria-hidden="true"/>}
            {change}
          </span>
          {maximum != null && uncapped != null && (expanded || capChanged || reserveChanged) &&
            <span className="swap-uncapped">
              {reserveChanged && <>{fmt(impact.beforeUncapped)}% → </>}{fmt(uncapped)}% uncapped
              {(expanded || capChanged) && <> · {capChanged && <>{fmt(impact.beforeMaximum)}% → </>}{fmt(maximum)}% cap</>}
            </span>}
          {check?.status === 'miss' && <span className="swap-shortfall">{shortfall(check)}</span>}
          {check?.status === 'met' && <span className="sr-only">Meets goal</span>}
        </div>
        {progress != null && <span className="swap-meter" aria-hidden="true">
          <span style={{ width: progress * 100 + '%' }}/>
        </span>}
      </div>
    </div>
  </td>;
}

type Props = {
  lines: ImpactRow[];
  rows: Decision[];
  active: Decision;
  slot: string;
  headings?: ReactNode;
};

export function ImpactTable({ lines, rows, active, slot, headings }: Props) {
  const comparing = !!headings;
  const hasGoals = lines.some(line => line.goal != null);
  const selected = rows.indexOf(active);
  return <table className="swap-goals" data-slots={rows.length} data-has-goals={hasGoals}
    aria-label={comparing ? (hasGoals ? 'Build goals by replacement slot' : 'Character changes by replacement slot')
      : 'Character stats after swapping ' + slot}>
    <thead><tr>
      {comparing ? <>
        {lines.length > 0 && <th scope="col" className="swap-axis">
          <strong>Character</strong><small>{hasGoals ? 'Now → Goal' : 'Now'}</small>
        </th>}
        {headings}
      </> : <>
        <th scope="col">Stat</th>
        <th scope="col">Now</th>
        <th scope="col"><span className="swap-after-column">After</span>Change</th>
        {hasGoals && <th scope="col">Goal</th>}
      </>}
    </tr></thead>
    <tbody>{lines.map(line => {
      const { key, before, goal, cells } = line;
      const Icon = icons[key];
      return <tr key={key} data-stat={key} data-goal={goal != null}>
        <th scope="row" className="swap-axis">
          <span><Icon size={16} aria-hidden="true"/>{impactLabels[key]}</span>
          {comparing && <small>{stat(key, before)}{goal != null && ' → ' + stat(key, goal)}</small>}
        </th>
        {!comparing && <td className="swap-before">{stat(key, before)}</td>}
        {cells.map((cell, i) => (comparing || i === selected) && <ImpactCell key={rows[i].slot}
          cell={cell} selected={i === selected} expanded={comparing}/>)}
        {!comparing && hasGoals && <td className="swap-goal">{goal != null ? stat(key, goal) : '—'}</td>}
      </tr>;
    })}</tbody>
  </table>;
}
