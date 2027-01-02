import { useState } from 'react';
import { activateBeltItem, beltChargesAfter, type BeltProfile } from '../../../../../calculation-engine/poe2/belt-activation';

export function BeltPreview({ profile }: { profile: BeltProfile }) {
  const [charges, setCharges] = useState(String(profile.capacity));
  const [elapsed, setElapsed] = useState('0');
  const [triggered, setTriggered] = useState(true);
  if (profile.event === 'constant') return null;
  const available = beltChargesAfter(profile, charges === '' ? NaN : Number(charges), elapsed === '' ? NaN : Number(elapsed));
  const result = activateBeltItem(profile, triggered ? profile.event : 'constant',
    available);
  const trigger = { manual: 'Manual use', 'cold-hit': 'Hit by cold damage', frozen: 'Became Frozen' }[profile.event];
  return <fieldset>
    <legend>Single event preview</legend>
    <label><input type="checkbox" checked={triggered}
      onChange={event => setTriggered(event.target.checked)} /> {trigger}</label>
    <label>Available charges <input type="number" min={0} max={profile.capacity} step={1}
      value={charges} onChange={event => setCharges(event.target.value)} /></label>
    {profile.belt && <label>Seconds before use (0–3,600)
      <input type="number" min={0} max={3600} step={1} value={elapsed} onChange={e => setElapsed(e.target.value)}/>
      {Number.isFinite(available) && <span> · {available} charges at use</span>}
    </label>}
    <p aria-live="polite">{result.active ? [
      result.remaining + ' charges left',
      result.duration ? result.duration + ' s duration' : 'instant',
      result.recovery && result.recovery.amount + ' ' + result.recovery.pool + ' recovered',
      result.energyShieldRecovery && result.energyShieldRecovery + ' Energy Shield recovered',
      result.powerChargesGranted ? '+1 Power Charge' : '',
    ].filter(Boolean).join(' · ') : result.reason}</p>
    <button type="button" disabled={!result.active}
      onClick={() => { if (result.active) { setCharges(String(result.remaining)); setElapsed('0'); } }}>Spend preview charges</button>
    <button type="button" onClick={() => setCharges(String(profile.capacity))}>Refill</button>
    <small>Each preview starts at whole charges after prior effects expire. The build stays unchanged.</small>
  </fieldset>;
}
