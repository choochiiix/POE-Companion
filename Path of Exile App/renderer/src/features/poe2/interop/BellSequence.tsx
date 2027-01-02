import { useState } from 'react';
import { bellSequence } from '../../../../../calculation-engine/poe2/tempest-bell';
import { getEquippedItem, isRecord } from '../character-model';
import type { Build } from '../platform';
import { customSuffix } from './special-rolls';
import { martialPassive } from './placements';

function comboChance(build: Build) {
  const weapon = getEquippedItem(build, 'main-hand', build.weaponSet === 2 ? 2 : 1);
  const ref = weapon?.pobReference;
  if (weapon?.itemClass !== 'Warstaff' || typeof weapon.itemLevel !== 'number' ||
      !isRecord(ref) || !Array.isArray(ref.properties) || !Array.isArray(ref.explicit) ||
      ![...ref.properties, ...ref.explicit].every(line => typeof line === 'string')) return;
  const roll = customSuffix(ref.properties, ref.explicit, 'Warstaff', weapon.itemLevel);
  return roll?.stats.find(stat => stat.id === 'additional_combo_gain_chance_%')?.min;
}

export function BellSequence({ build, tree, apply }: {
  build: Build; tree: unknown; apply: (hits: number) => void;
}) {
  const [switched, switchSet] = useState(false);
  const [times, setTimes] = useState('0, 300, 600');
  const [values, setValues] = useState({ strikes: '4', otherAttackHits: '0', extraComboEvents: '0', rechargeDelayMs: '0' });
  const adept = martialPassive(build, tree, '41751');
  const master = martialPassive(build, tree, '61586');
  const chance = comboChance(build);
  const count = (value: string) => /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  const result = bellSequence({ adept, master, switched, strikes: count(values.strikes),
    otherAttackHits: count(values.otherAttackHits), extraComboEvents: chance ? count(values.extraComboEvents) : 0,
    rechargeDelayMs: count(values.rechargeDelayMs), hitTimesMs: times.trim() ? times.split(',').map(count) : [] });
  return <details className="poe2-foreign-original">
    <summary>Tempest Bell · Combo and shockwaves</summary>
    <p>Single Bell preview. Start at zero Combo and place once after the listed hits.
      Enter successful hits on enemies with other skills, before any switch.</p>
    <p>Martial Adept {adept ? 'active' : 'inactive'} · Martial Master {master ? 'active' : 'inactive'}</p>
    {([['strikes', 'Strike hits'], ['otherAttackHits', 'Other attack hits'],
      ['extraComboEvents', 'Observed extra Combo gains (' + chance + '% chance on Hit)'],
      ['rechargeDelayMs', 'Current Energy Shield recharge delay (ms)']] as const).map(([key, label]) =>
      key === 'extraComboEvents' && !chance ? null :
      <label key={key}>{label} <input type="number" min={0} max={60000} value={values[key]}
        onChange={e => setValues({ ...values, [key]: e.target.value })}/></label>)}
    <label><input type="checkbox" checked={switched} onChange={e => switchSet(e.target.checked)}/>
      Switch away from the original set before use</label>
    <label>Hits on the Bell in milliseconds after placement, separated by commas
      <input value={times} maxLength={600} onChange={e => setTimes(e.target.value)}/></label>
    {!result ? <p role="alert">Use nonnegative whole numbers up to 60,000, at most one bonus per hit and up to 100 ordered times.</p> :
      <><p>Combo earned {result.earned} · Available {result.combo}/4 · {result.placed ? 'Placed' : 'Cannot place'}</p>
        <p>Recharge delay reduced by {result.delayCut} ms · {result.remainingDelay} ms remaining</p>
        {result.placed && <><p>{result.hits}/10 hits · {result.events.filter(row => row.hit).length} shockwaves.
          Each wave has a 300 ms cooldown. The Bell lasts up to 6 seconds.</p>
          {result.events.map(({ms, reason, hit}, index) => <p key={index}>{ms} ms · {reason}{' '}
            {hit && <button type="button" onClick={() => apply(hit)}>Use hit {hit} for Shockwave quality</button>}</p>)}</>}
      </>}
  </details>;
}
