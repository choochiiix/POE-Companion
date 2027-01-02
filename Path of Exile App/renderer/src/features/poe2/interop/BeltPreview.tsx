import { useState } from 'react';
import { activateBeltItem, type BeltProfile } from '../../../../../calculation-engine/poe2/belt-activation';

export function BeltPreview({ profile }: { profile: BeltProfile }) {
  const [charges, setCharges] = useState(String(profile.capacity));
  const [triggered, setTriggered] = useState(true);
  if (profile.event === 'constant') return null;
  const result = activateBeltItem(profile, triggered ? profile.event : 'constant',
    charges === '' ? NaN : Number(charges));
  const trigger = { manual: 'Manual use', 'cold-hit': 'Hit by cold damage', frozen: 'Became Frozen' }[profile.event];
  return <fieldset>
    <legend>Single event preview</legend>
    <label><input type="checkbox" checked={triggered}
      onChange={event => setTriggered(event.target.checked)} /> {trigger}</label>
    <label>Available charges <input type="number" min={0} max={profile.capacity} step={1}
      value={charges} onChange={event => setCharges(event.target.value)} /></label>
    <p aria-live="polite">{result.active ? [
      result.remaining + ' charges left',
      result.duration ? result.duration + ' s duration' : 'instant',
      result.recovery && result.recovery.amount + ' ' + result.recovery.pool + ' recovered',
      result.powerChargesGranted ? '+1 Power Charge' : '',
    ].filter(Boolean).join(' · ') : result.reason}</p>
    <button type="button" disabled={!result.active}
      onClick={() => { if (result.active) setCharges(String(result.remaining)); }}>Spend preview charges</button>
    <button type="button" onClick={() => setCharges(String(profile.capacity))}>Refill</button>
    <small>Each event starts after prior effects expire. No automatic charge gain or build changes.</small>
  </fieldset>;
}
