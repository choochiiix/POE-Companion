import { evaluateBuildMetricEligibility } from './evaluation';
import type { evaluateBuild } from './evaluation';
import type { Poe2DamageType } from '../../../../calculation-engine/poe2/index.ts';

type Evaluation = ReturnType<typeof evaluateBuild>;

const damageTypes: readonly Poe2DamageType[] = ['physical', 'fire', 'cold', 'lightning', 'chaos'];

function number(value: number | null | undefined, digits = 2) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? 'Unknown'
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

function percent(value: number | null | undefined) {
  return value === null || value === undefined ? 'Unknown' : `${number(value, 2)}%`;
}

function statusText(status: string) {
  return status.replaceAll('-', ' ');
}

/** Read-only explanation of the selected hit returned by the production evaluator. */
export function DamageEvent({ evaluation }: { evaluation: Evaluation }) {
  const { input, result } = evaluation;
  const offence = result.offence;
  const skill = input.skill;
  const selected = result.skillIdentity;
  const hitGate = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
  const dpsGate = evaluateBuildMetricEligibility(evaluation, 'offence.dps');
  const damageRows = offence ? damageTypes
    .map(type => ({ type, range: offence.damage[type] }))
    .filter(row => row.range.min !== 0 || row.range.max !== 0) : [];
  const conversions = skill?.intrinsicPhysicalSplits ??
    (skill?.intrinsicPhysicalConversion ? [skill.intrinsicPhysicalConversion] : []);
  const weaponSources = (input.equipment ?? []).filter(item => item.weapon &&
    (item.slot === 'main-hand' || item.slot === 'off-hand') &&
    (!item.weaponSet || item.weaponSet === (input.weaponSet ?? 1)));
  const effectiveLevel = skill?.mechanicProfile?.level;

  return <section className="poe2-damage-event" aria-labelledby="poe2-damage-event-title">
    <header>
      <h2 id="poe2-damage-event-title">Selected damage event</h2>
      <p>{offence?.skillName ?? skill?.name ?? selected?.skillId ?? 'No resolved skill'}
        {selected ? ` · Part ${input.skill?.skillPart ?? evaluation.context.skillPart ?? 1}` : ''}
        {input.weaponSet ? ` · Weapon set ${input.weaponSet}` : ''}</p>
    </header>

    <dl>
      <div><dt>Event gate</dt><dd>{statusText(hitGate.status)}</dd></div>
      <div><dt>Selected definition</dt><dd>{selected?.skillDefinitionId ?? skill?.skillDefinitionId ?? 'Unknown'}</dd></div>
      <div><dt>Stat set</dt><dd>{selected?.statSetId ?? skill?.statSetId ?? 'Unknown'}</dd></div>
      <div><dt>Actor</dt><dd>{skill?.mechanicProfile?.actor ?? 'Unknown'} · {skill?.kind ?? 'unknown'} skill</dd></div>
      <div><dt>Gem level / effective level / quality</dt><dd>{
        `${evaluation.context.gemLevel ?? 'Unknown'} / ${effectiveLevel ?? 'Unknown'} / ${evaluation.context.quality ?? 'Unknown'}`
      }</dd></div>
      <div><dt>Active weapon requirements</dt><dd>{weaponSources.length
        ? weaponSources.map(item => `${item.slot}: ${item.itemId ?? item.sourceId}`).join('; ')
        : 'No resolved active weapon source'}</dd></div>
      <div><dt>Supports in evaluated input</dt><dd>{skill?.verifiedSupportIds?.length
        ? skill.verifiedSupportIds.join(', ')
        : skill?.supportMechanicsVerified === false ? 'Unverified or unsupported' : 'None resolved'}</dd></div>
      <div><dt>Mana cost</dt><dd>{result.skillManaCost.value === null
        ? `Unknown${result.skillManaCost.reason ? ` · ${result.skillManaCost.reason}` : ''}`
        : number(result.skillManaCost.value)}</dd></div>
    </dl>

    {hitGate.reasons.length > 0 && <p role="note">{hitGate.reasons.join(' ')}</p>}

    {offence ? <>
      <h3>Damage range by type</h3>
      {damageRows.length ? <table>
        <thead><tr><th scope="col">Type</th><th scope="col">Range</th><th scope="col">Average after target resistance</th></tr></thead>
        <tbody>{damageRows.map(({ type, range }) => <tr key={type}>
          <th scope="row">{type}</th>
          <td>{number(range.min)}–{number(range.max)}</td>
          <td>{number(range.afterResistance)}</td>
        </tr>)}</tbody>
      </table> : <p>No supported hit damage range is available.</p>}

      <dl>
        <div><dt>Expected damage per attempt</dt><dd>{number(offence.averageHit)}</dd></div>
        <div><dt>Chance to connect</dt><dd>{percent(offence.chanceToHit)}</dd></div>
        <div><dt>Critical chance</dt><dd>{percent(offence.criticalChance)}</dd></div>
        <div><dt>Critical multiplier</dt><dd>{offence.criticalMultiplier === null
          ? 'Unknown' : `${number(offence.criticalMultiplier * 100)}%`}</dd></div>
        <div><dt>Existing DPS metric</dt><dd>{number(offence.dps)} ({statusText(dpsGate.status)})</dd></div>
      </dl>
      <p role="note">The engine's expected damage per attempt already applies its supported target resistance,
        critical expectation, and attack hit chance. DPS is the existing engine metric and is not derived again here.</p>
      {offence.chanceToHit === null && <p role="note">Connection chance is unknown; the engine's hit value does not apply an accuracy adjustment.</p>}
      {offence.criticalChance === null && <p role="note">Critical chance is unknown; no critical expectation is applied to the displayed hit value.</p>}

      {conversions.length > 0 && <details>
        <summary>Conversion order</summary>
        <p>Intrinsic conversion splits the original physical range before damage scaling. Destinations share that same original range.</p>
        <ul>{conversions.map((conversion, index) => <li key={`${conversion.destination}-${index}`}>
          {number(conversion.percent)}% physical to {conversion.destination}
        </li>)}</ul>
        <p>Displayed ranges are the production engine's final typed ranges after supported scaling and rounding.</p>
        <p>Gain as extra is applied from the post-conversion snapshot and does not recursively feed another gain.</p>
      </details>}

      {input.armourBreak && <details>
        <summary>Post-hit armour break</summary>
        <p>This effect follows the selected hit. Its value is not folded into the hit that applies it.</p>
        <dl>
          <div><dt>Base break</dt><dd>{number(input.armourBreak.base)}</dd></div>
          <div><dt>Quality increase</dt><dd>{number(input.armourBreak.increased)}%</dd></div>
          <div><dt>More from support</dt><dd>{number(input.armourBreak.more)}%</dd></div>
          <div><dt>Break amount before downstream rounding</dt><dd>{number(input.armourBreak.unrounded, 4)}</dd></div>
        </dl>
      </details>}
    </> : <p>No supported selected hit is available. The gate above keeps this event unavailable instead of treating missing damage as zero.</p>}

    <details>
      <summary>Evaluation blockers and assumptions</summary>
      <ul>
        {result.requirements.map((requirement, index) => <li key={`requirement-${index}`}>
          {requirement.slot} · {requirement.itemId ?? requirement.sourceId}: {requirement.status}
          {requirement.reasons.length ? ` · ${requirement.reasons.join(' ')}` : ''}
        </li>)}
        {result.diagnostics.map((diagnostic, index) => <li key={`${diagnostic.sourceId}-${index}`}>
          {diagnostic.sourceId}: {diagnostic.effect}
        </li>)}
        {result.assumptions.map((assumption, index) => <li key={`assumption-${index}`}>{assumption}</li>)}
        {!result.diagnostics.length && !result.assumptions.length && <li>No additional diagnostics or assumptions.</li>}
      </ul>
    </details>
  </section>;
}
