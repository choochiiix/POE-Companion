import { useEffect, useMemo, useState } from 'react';
import type { Props } from './platform';
import { fetchJson } from '@/adapters/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import {useLab} from './intelligence/lab'
import {evaluateBuild,evaluateBuildMetricEligibility} from './evaluation'
import {type Poe2CalculationData} from './calculations-adapter';
import type { Poe2Breakdown, Poe2DamageType, Poe2Pool } from '../../../../calculation-engine/poe2/index.ts';
import './calculations.css';
import { Combat } from './Combat';
import { TargetCullingContext } from './TargetCullingContext';
import { SupportCombatContextFields } from './SupportCombatContextFields';

const damageTypes: Poe2DamageType[] = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const corePools: { id: Poe2Pool; label: string }[] = [
  { id: 'life', label: 'Life' }, { id: 'mana', label: 'Mana' }, { id: 'spirit', label: 'Spirit' },
  { id: 'energyShield', label: 'Energy Shield' }, { id: 'armour', label: 'Armour' },
  { id: 'evasion', label: 'Evasion' }, { id: 'ward', label: 'Ward' },
];
const format = (value: number | null | undefined) => value == null || !Number.isFinite(value)
  ? '—'
  : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

function metricNote(evaluation: ReturnType<typeof evaluateBuild> | undefined, metricId: string): string | undefined {
  if (!evaluation || evaluateBuildMetricEligibility(evaluation, metricId).status === 'eligible') return undefined;
  const result = evaluation.result;
  const validity = result.validity[metricId];
  const eligibility = evaluateBuildMetricEligibility(evaluation, metricId);
  const reasons = [...(validity?.reasons ?? []), ...eligibility.reasons]
    .filter((reason, index, rows) => rows.indexOf(reason) === index).join(' ');
  return validity?.status === 'verified'
    ? `Runtime inputs are complete; Phase 4 eligibility is ${eligibility.status}. ${reasons}`
    : `${validity?.status ?? 'Runtime validity unavailable'}. ${reasons}`;
}

async function loadFirst<T>(paths: readonly string[]): Promise<{ value?: T; error?: string }> {
  let issue = 'No local source endpoint was configured.';
  for (const path of paths) {
    try {
      return { value: await fetchJson<T>(path) };
    } catch (error) {
      issue = error instanceof Error ? error.message : String(error);
    }
  }
  return { error: issue };
}

function Breakdown({ breakdown }: { breakdown?: Poe2Breakdown }) {
  if (!breakdown) return null;
  return <details className="poe2-calc-breakdown">
    <summary>Modifier breakdown · {format(breakdown.value)}</summary>
    <p>Base {format(breakdown.base)} · increased {format(breakdown.increased)}% · more multiplier {format(breakdown.more)}×</p>
    {breakdown.contributions.length > 0 && <ul>{breakdown.contributions.map((entry, index) =>
      <li key={`${entry.sourceId}:${entry.id}:${index}`}>{entry.sourceId}: {entry.value > 0 ? '+' : ''}{format(entry.value)} {entry.kind} {entry.stat}</li>,
    )}</ul>}
  </details>;
}

export default function Calculations({ build, active }: Props) {
  const [data, setData] = useState<Poe2CalculationData>();
  const [sourceIssues, setSourceIssues] = useState<string[]>([]);
  const [hitAmount, setHitAmount] = useState('1000');
  const [hitType, setHitType] = useState<Poe2DamageType>('physical');
  const lab=useLab()
  const {encounter,setEncounter}=lab
  const [presetName,setPresetName]=useState('')
  const [presetStatus,setPresetStatus]=useState('')
  const resistancePenalty=String(encounter.penalty)
  const setResistancePenalty=(value:string)=>setEncounter({...encounter,penalty:Number(value)})
  const setEnemyContext=(key:'accuracy'|'evasion'|'distanceMeters',value:string)=>setEncounter({...encounter,[key]:value.trim()===''?undefined:Number(value)})
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setLoading(true);
    Promise.all([
      loadFirst<unknown>(['/poe2/tree/tree.json']),
      loadFirst<unknown>(['/poe2/skills/data.json']),
      loadFirst<unknown>(['/poe2/items/items.json']),
      loadFirst<unknown>(['/poe2/character/classes.json']),
      loadFirst<unknown>(['/poe2/augments/index.json']),
    ]).then(([tree, skills, items, characters, augments]) => {
      if (!alive) return;
      const value: Poe2CalculationData = {
        ...(tree.value !== undefined ? { tree: tree.value } : {}),
        ...(skills.value !== undefined ? { skills: skills.value } : {}),
        ...(items.value !== undefined ? { items: items.value } : {}),
        ...(characters.value !== undefined ? { characters: characters.value } : {}),
        ...(augments.value !== undefined ? { augments: augments.value } : {}),
        snapshotId: 'poe2-1.0.0-hotfix9',
        patch: '1.0.0 Hotfix 9',
      };
      setData(value);
      setSourceIssues([tree.error, skills.error, items.error, characters.error, augments.error].filter((issue): issue is string => Boolean(issue)));
      setLoading(false);
    });
    return () => { alive = false; };
  }, [active]);

  const validHit = hitAmount.trim() !== '' && Number.isFinite(Number(hitAmount)) && Number(hitAmount) >= 0 && Number(hitAmount) <= 1e9;
  const validPenalty = resistancePenalty.trim() !== '' && Number.isFinite(Number(resistancePenalty)) && Number(resistancePenalty) >= -200 && Number(resistancePenalty) <= 0;
  const evaluation = useMemo(() => {
    const scenario = validHit && Number(hitAmount) > 0 ? { damage: { [hitType]: Number(hitAmount) } } : undefined;
    const inputBuild = validPenalty
      ? { ...build, calculation: { ...((build.calculation && typeof build.calculation === 'object') ? build.calculation as Record<string, unknown> : {}), resistancePenalty: Number(resistancePenalty) } }
      : build;
    try {
      return evaluateBuild(inputBuild, data ?? {}, encounter.penalty, encounter.enemy, scenario, encounter);
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) } as const;
    }
  }, [build, data, hitAmount, hitType, validHit, resistancePenalty, validPenalty, encounter]);

  if (!active) return null;
  const failed = 'error' in evaluation;
  const evaluated = failed ? undefined : evaluation;
  const calculation = evaluated?.result;
  const provider = evaluated?.provider;
  const offenceEligible = evaluated ? evaluateBuildMetricEligibility(evaluated, 'offence.dps').status === 'eligible' : false;
  const diagnostics = calculation?.diagnostics ?? [];
  const hasBaseResources = Object.values(calculation?.resources ?? {}).some(metric => metric.value !== null);
  const isPartial = calculation?.status === 'partial' || diagnostics.length > 0 || !hasBaseResources || sourceIssues.length > 0;
  const offence = calculation?.offence;
  const selectedSkill = Array.isArray(build.poe2Skills)
    ? (build.poe2Skills as Record<string, unknown>[]).find(skill => skill.selected === true && (skill.weaponSet === undefined || skill.weaponSet === (build.weaponSet ?? 1)))
    : undefined;
  const skillName = typeof selectedSkill?.name === 'string' ? selectedSkill.name : 'Selected skill';

  return <div className="poe2-calculations" aria-label="PoE 2 build calculations">
    <header className="poe2-calculations-header">
      <div><small>POE 2 · {data?.patch?.toUpperCase() ?? '1.0.0 HOTFIX 9'}</small><h2>Calculations</h2></div>
      <span className={`poe2-calc-status ${isPartial ? 'is-partial' : 'is-subset'}`}>
        {isPartial ? 'Partial · review diagnostics' : 'Supported subset'}
      </span>
    </header>
    <p role="status">Companion independent TypeScript engine · {provider ? `${provider.id} v${provider.version}` : 'calculation unavailable'} · partial mechanical coverage</p>

    <div className="poe2-calculation-grid">
      <Panel title="Resources and defences" description="Companion TypeScript subset. Values without a supplied base are left unavailable.">
        <div className="poe2-calc-metrics">
          {corePools.map(({ id, label }) => {
            const metric = calculation?.resources[id];
            const validity = calculation?.validity[`resources.${id}`];
            const eligibilityNote = metricNote(evaluated, `resources.${id}`);
            return <div className="poe2-calc-metric" key={id}>
              <span>{label}</span>
              <strong>{metric?.value === null || metric?.value === undefined ? '—' : format(metric.value)}</strong>
              {eligibilityNote && <small>{eligibilityNote}</small>}
              {metric?.breakdown && <Breakdown breakdown={metric.breakdown} />}
              {metric?.reason && <small>{metric.reason}</small>}
              {validity && validity.status !== 'verified' && <small title={validity.reasons.join(' ')}>{validity.status} · known subtotal or unavailable</small>}
            </div>;
          })}
        </div>
        <div className="poe2-calc-resistances">
          <h3>Resistances</h3>
          <label className="poe2-calc-inline-control">Campaign resistance penalty
            <Input type="number" min="-200" max="0" step="1" value={resistancePenalty} aria-invalid={!validPenalty} onChange={event => setResistancePenalty(event.target.value)} />
          </label>
          <details className="poe2-calc-breakdown"><summary>Saved encounter presets · {lab.encounterPresets.length}/20</summary>
            <p>Saving stores the verified campaign penalty and enemy resistance. Imported fields are kept as inert references. Applying a preset updates only the two supported Lab inputs.</p>
            <label>Preset name<Input aria-label="Encounter preset name" maxLength={100} value={presetName} onChange={event=>setPresetName(event.target.value)} /></label>
            <Button size="sm" variant="outline" disabled={!presetName.trim()||lab.encounterPresets.length>=20} onClick={()=>{
              try {
                const imported=lab.build.importedEncounter as {referenceInputs?:unknown}|undefined
                lab.saveEncounterPreset(presetName,Array.isArray(imported?.referenceInputs)?imported.referenceInputs as {name:string;attributes:Record<string,string>}[]:undefined)
                setPresetName('');setPresetStatus('Encounter preset saved.')
              } catch(error) { setPresetStatus(error instanceof Error?error.message:'Preset could not be saved.') }
            }}>Save current encounter</Button>
            {lab.encounterPresets.map(preset=><div className="poe2-calc-preset" key={preset.id}>
              <span>{preset.name} · penalty {preset.penalty}% · enemy {preset.enemy}%</span>
              <Button size="sm" variant="outline" onClick={()=>{lab.applyEncounterPreset(preset.id);setPresetStatus(`Applied ${preset.name}; reference inputs remain inactive.`)}}>Apply {preset.name}</Button>
              <Button size="sm" variant="outline" onClick={()=>lab.removeEncounterPreset(preset.id)}>Remove {preset.name}</Button>
              {preset.referenceInputs?.length? <details><summary>Inert source fields · {preset.referenceInputs.length}</summary><pre>{JSON.stringify(preset.referenceInputs,null,2)}</pre></details>:null}
            </div>)}
            {presetStatus&&<p role="status">{presetStatus}</p>}
          </details>
        <p className="poe2-calc-assumption">Set this to match your current campaign progress; it starts at 0% because the build does not track completed acts.</p>
        {!validPenalty && <p className="poe2-calc-error">Enter a resistance penalty from −200% to 0%.</p>}
          <div className="poe2-calc-resistance-grid">{Object.entries(calculation?.resistances ?? {}).map(([type, value]) =>
            <div key={type}><span>{type}</span><strong>{format(value.effective)}%</strong><small>uncapped {format(value.uncapped)}% · max {format(value.maximum)}%</small>
              {metricNote(evaluated, `resistances.${type}`) && <small>{metricNote(evaluated, `resistances.${type}`)}</small>}
              {calculation?.validity[`resistances.${type}`]?.status !== 'verified' && <small>{calculation?.validity[`resistances.${type}`]?.status} · reward state or source context unresolved</small>}
            </div>,
          )}</div>
          <details className="poe2-calc-breakdown"><summary>Hit chance context</summary>
            <p>These session-only inputs supply enemy accuracy for incoming hits, target evasion for outgoing attacks, and your attack distance. Blank fields use any context saved with the build. Incoming hit chance uses the player rule; outgoing hit chance uses the monster rule. Encounter presets retain only campaign penalty and enemy resistance.</p>
            <div className="poe2-calc-scenario">
              <label>Enemy accuracy<Input type="number" min="0" max="1000000000" step="any" value={encounter.accuracy ?? ''} onChange={event=>setEnemyContext('accuracy',event.target.value)} /></label>
              <label>Target evasion<Input type="number" min="0" max="1000000000" step="any" value={encounter.evasion ?? ''} onChange={event=>setEnemyContext('evasion',event.target.value)} /></label>
              <label>Attack distance (m)<Input type="number" min="0" max="1000" step="any" value={encounter.distanceMeters ?? ''} onChange={event=>setEnemyContext('distanceMeters',event.target.value)} /></label>
            </div>
          </details>
          <details className="poe2-calc-breakdown"><summary>Target prerequisites</summary>
            <p>Specify the target state for this calculation. Unknown conditions remain unresolved. These settings apply to the current session.</p>
            <div className="poe2-calc-scenario">
              <TargetCullingContext value={encounter.targetInCullingRange}
                onChange={targetInCullingRange=>setEncounter({...encounter,targetInCullingRange})}
                noOtherTargets={encounter.noOtherTargets}
                onNoOtherTargetsChange={noOtherTargets=>setEncounter({...encounter,noOtherTargets})} />
            </div>
          </details>
          <SupportCombatContextFields value={encounter.supportCombat??{}}
            onChange={supportCombat=>setEncounter({...encounter,supportCombat})} />
          <h3>Attributes and hit ratings</h3>
          <div className="poe2-calc-resistance-grid">
            {(['strength', 'dexterity', 'intelligence'] as const).map(attribute => <div key={attribute}>
              <span>{attribute}</span><strong>{format(calculation?.attributes[attribute].value)}</strong>
              {metricNote(evaluated, `attributes.${attribute}`) && <small>{metricNote(evaluated, `attributes.${attribute}`)}</small>}
              {calculation?.attributes[attribute].breakdown && <Breakdown breakdown={calculation.attributes[attribute].breakdown} />}
            </div>)}
            <div><span>Player Accuracy</span><strong>{format(calculation?.defences.playerAccuracy.value)}</strong><small>{calculation?.defences.playerAccuracy.reason}</small>{metricNote(evaluated, 'defences.playerAccuracy') && <small>{metricNote(evaluated, 'defences.playerAccuracy')}</small>}</div>
            <div><span>Player Evasion</span><strong>{format(calculation?.defences.playerEvasion.value)}</strong><small>{calculation?.defences.playerEvasion.reason}</small>{metricNote(evaluated, 'defences.playerEvasion') && <small>{metricNote(evaluated, 'defences.playerEvasion')}</small>}</div>
            <div><span>Outgoing chance to hit</span><strong>{format(calculation?.defences.outgoingChanceToHit.value)}%</strong><small>{calculation?.defences.outgoingChanceToHit.reason}</small>{metricNote(evaluated, 'defences.outgoingChanceToHit') && <small>{metricNote(evaluated, 'defences.outgoingChanceToHit')}</small>}</div>
            <div><span>Incoming chance to evade</span><strong>{format(calculation?.defences.chanceToEvadeIncomingHit.value)}%</strong><small>{calculation?.defences.chanceToEvadeIncomingHit.reason}</small>{metricNote(evaluated, 'defences.chanceToEvadeIncomingHit') && <small>{metricNote(evaluated, 'defences.chanceToEvadeIncomingHit')}</small>}</div>
          </div>
          <h3>Spirit reservation</h3>
          <p>Reserved {format(calculation?.reservation.used.value)} / {format(calculation?.reservation.capacity.value)} Spirit · remaining {format(calculation?.reservation.remaining.value)}</p>
          {metricNote(evaluated, 'reservation.remaining') && <small>{metricNote(evaluated, 'reservation.remaining')}</small>}
          {calculation?.reservation.used.reason && <small>{calculation.reservation.used.reason}</small>}
          {calculation?.reservation.groups.map(group => <p key={group.sourceId}>{group.name ?? group.skillId} · level {group.level} · {format(group.cost)} Spirit{group.reason ? ` · ${group.reason}` : ''}</p>)}
          <h3>Equipment and gem requirements</h3>
          {calculation?.requirements.length ? calculation.requirements.map(row => <p key={row.sourceId}>
            {row.itemId ?? row.sourceId} · {row.slot} · {row.status}
            {Object.keys(row.deficits).length ? ` · deficits ${Object.entries(row.deficits).map(([key, value]) => `${key} ${format(value)}`).join(', ')}` : ''}
            {row.reasons.length ? ` · ${row.reasons.join(' ')}` : ''}
          </p>) : <p>No equipped item or active gem requirements were supplied.</p>}
        </div>
      </Panel>

      <Panel title="Offence" description="Companion TypeScript subset. One selected skill, single-hit model, no trigger or damage-over-time model.">
        {offence ? <>
          <div className="poe2-calc-offence-summary"><div><span>{offence.skillName ?? skillName}</span><strong>{format(offence.dps)} {offenceEligible ? 'verified hit DPS' : 'provisional hit-DPS subtotal'}</strong></div>
            <dl><div><dt>Expected hit per activation</dt><dd>{format(offence.averageHit)}</dd></div><div><dt>Rate</dt><dd>{format(offence.rate)}/s</dd></div>
              <div><dt>Chance to hit</dt><dd>{offence.chanceToHit === null ? 'Not supplied' : `${format(offence.chanceToHit)}%`}</dd></div>
              <div><dt>Critical chance</dt><dd>{offence.criticalChance === null ? 'Not supplied' : `${format(offence.criticalChance)}%`}</dd></div>
              <div><dt>Upfront Mana cost</dt><dd>{calculation?.skillManaCost.value == null ? 'Unavailable' : format(calculation.skillManaCost.value)}</dd></div></dl>
          </div>
          {!offenceEligible && <p className="poe2-calc-assumption">DPS is provisional and cannot be used for deltas or recommendations. {metricNote(evaluated, 'offence.dps')}</p>}
          {offence.chanceToHit === null && <p className="poe2-calc-assumption">Hit chance is unavailable. This hit DPS is not adjusted for misses and cannot verify a DPS gain.</p>}
          <div className="poe2-calc-damage-table"><strong>Average damage by type</strong>{damageTypes.map(type =>
            <div key={type}><span>{type}</span><span>{format(offence.damage[type].min)}–{format(offence.damage[type].max)}</span><strong>{format(offence.damage[type].average)}</strong></div>,
          )}</div>
        </> : <p className="poe2-calc-empty">{selectedSkill ? `Base damage or action time for ${skillName} is not available in the pinned snapshot.` : 'Select a skill group in Skills to calculate offence.'}</p>}
      </Panel>

      <Panel title="Incoming hit" description="Temporary scenario. This control does not change the saved build.">
        <div className="poe2-calc-scenario">
          <label>Hit damage<Input type="number" min="0" max="1000000000" step="any" value={hitAmount} aria-invalid={!validHit} onChange={event => setHitAmount(event.target.value)} /></label>
          <label>Damage type<SpringSelect aria-label="Incoming hit damage type" value={hitType} onChange={event => setHitType(event.target.value as Poe2DamageType)}>{damageTypes.map(type => <option key={type} value={type}>{type[0]!.toUpperCase() + type.slice(1)}</option>)}</SpringSelect></label>
        </div>
        <Combat data={data} amount={validHit?Number(hitAmount):0} type={hitType} penalty={validPenalty?Number(resistancePenalty):NaN} restore={(n,t,p)=>{setHitAmount(String(n));setHitType(t);setResistancePenalty(String(p))}}/>
        {!validHit && <p className="poe2-calc-error">Enter damage from 0 to 1,000,000,000.</p>}
        {calculation?.incomingHit && <dl className="poe2-calc-hit-result"><div><dt>Damage before defences</dt><dd>{format(calculation.incomingHit.raw)}</dd></div><div><dt>After supported defences</dt><dd>{format(calculation.incomingHit.afterDefences)}</dd></div>
          {damageTypes.map(type => <div key={type}><dt>{type}</dt><dd>{format(calculation.incomingHit!.byType[type].afterDefences)}</dd></div>)}</dl>}
      </Panel>

      <Panel title="Diagnostics and assumptions" description="The calculation reports unresolved effects instead of treating them as zero-cost mechanics.">
        {loading && <p role="status">Loading pinned local PoE 2 calculation data…</p>}
        {sourceIssues.length > 0 && <div className="poe2-calc-source-issues" role="status"><strong>Some local sources could not be loaded.</strong><ul>{sourceIssues.map(issue => <li key={issue}>{issue}</li>)}</ul></div>}
        {failed && <p className="poe2-calc-error" role="alert">Calculation unavailable: {evaluation.error}</p>}
        {diagnostics.length > 0 ? <ul className="poe2-calc-diagnostics">{diagnostics.map(({ sourceId, effect }, index) => <li key={`${sourceId}:${index}`}><strong>{sourceId}</strong> · {effect}</li>)}</ul> : !loading && <p>No unresolved source effects were reported for the current inputs.</p>}
        {calculation?.assumptions.map(assumption => <p className="poe2-calc-assumption" key={assumption}>{assumption}</p>)}
      </Panel>
    </div>
  </div>;
}
