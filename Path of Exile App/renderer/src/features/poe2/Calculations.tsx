import { openTool } from './tools';
import { resolveSelectedSkillGroup } from './selected-skill-group.ts';
import { ActionWindow } from './ActionWindow.tsx';
import { SelectedComponents } from './ComponentDetails';
import { useEffect, useMemo, useState } from 'react';
import { poe2Patch, poe2SnapshotVersion, type Props } from './platform';
import { isRecord } from './character-model';
import { evictJsonIfSame, fetchJson } from '@/adapters/api';
import { Input } from '@/components/ui/input';
import { ArrowRight, ChevronDown, SkillsIcon } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import {useLab} from './intelligence/lab'
import {evaluateBuild,evaluateBuildMetricEligibility} from './evaluation'
import {type Poe2CalculationData} from './calculations-adapter';
import type { Poe2Breakdown, Poe2DamageType, Poe2Pool } from '../../../../calculation-engine/poe2/index.ts';
import './calculations.css';
import { Combat } from './Combat';
import { EncounterLab } from './encounter-lab/EncounterLab';
import { humanize } from './encounter-lab/breakdown-model';
import { SourceBreakdown } from './encounter-lab/SourceBreakdown';
import { DamageEvent } from './DamageEvent';
import { TimedActions } from './TimedActions';
import { DotWindow } from './DotWindow';
import { MetricEvidence } from './MetricEvidence';
import { EffectWindow } from './EffectWindow';
import { TargetCullingContext } from './TargetCullingContext';
import { BellSequence } from './interop/BellSequence';
import { SupportCombatContextFields } from './SupportCombatContextFields';
import { projectilePopulation, triggerThreshold, type PersistentComponent } from '../../../../calculation-engine/poe2/persistent-components.ts';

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
  if (!evaluation) return undefined;
  const eligibility = evaluateBuildMetricEligibility(evaluation, metricId);
  if (eligibility.status === 'eligible') return undefined;
  const result = evaluation.result;
  const validity = result.validity[metricId];
  const reasons = [...(validity?.reasons ?? []), ...eligibility.reasons]
    .filter((reason, index, rows) => rows.indexOf(reason) === index).join(' ');
  return validity?.status === 'verified'
    ? `Inputs verified. Optimization eligibility is ${eligibility.status}. ${reasons}`
    : `${validity?.status ?? 'Runtime validity unavailable'}. ${reasons}`;
}

async function readSource(path: string, validate?: (value: unknown) => boolean):
Promise<{ value?: unknown; error?: string }> {
  const request = fetchJson<unknown>(path);
  try {
    const value = await request;
    if (validate && !validate(value)) {
      evictJsonIfSame(path, request);
      throw Error('Invalid local data in ' + path);
    }
    return { value };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

type Evaluation = ReturnType<typeof evaluateBuild>;

function Diagnostics({ rows }: { rows: Evaluation['result']['diagnostics'] }) {
  const [query, setQuery] = useState('');
  const filterable = rows.length > 5;
  const term = filterable ? query.trim().toLowerCase() : '';
  const groups = new Map<string, string[]>();
  let count = 0;
  for (const { sourceId, effect } of rows) {
    if (term && !(sourceId + ' ' + effect).toLowerCase().includes(term)) continue;
    const effects = groups.get(sourceId) ?? [];
    effects.push(effect);
    groups.set(sourceId, effects);
    count++;
  }
  return <>
    <div className="diagnostic-filter">
      <strong role="status">{term ? count + ' of ' : ''}{rows.length} unresolved {rows.length === 1 ? 'effect' : 'effects'}</strong>
      {filterable && <Input type="search" value={query} aria-label="Filter unresolved effects"
        onChange={event => setQuery(event.target.value)} placeholder="Filter by source or effect" />}
    </div>
    {count === 0 && <Button size="sm" variant="outline" onClick={() => setQuery('')}>Clear filter</Button>}
    <ul className="poe2-calc-diagnostics">
      {[...groups].map(([source, effects]) => {
        const campaign = source === 'campaign:rewards';
        const list = <ul>{effects.map((effect, index) => <li key={index}>{effect}</li>)}</ul>;
        return <li key={source}>
          {campaign ? <>
            <div className="reward-diagnostics">
              <strong>Campaign rewards</strong>
              <Button size="sm" variant="outline" onClick={() => openTool('campaign')}>
                Review rewards <ArrowRight size={14}/>
              </Button>
            </div>
            <p>Unconfirmed rewards leave these stats at known subtotals.</p>
            <details key={term ? 'search' : 'summary'} open={!!term}>
              <summary>{effects.length} affected {effects.length === 1 ? 'stat' : 'stats'}</summary>
              {list}
            </details>
          </> : <><strong>{source}</strong>{list}</>}
        </li>;
      })}
    </ul>
  </>;
}

function Requirements({ rows }: { rows: Evaluation['result']['requirements'] }) {
  const met = rows.filter(row => row.status === 'met');
  const pending = rows.filter(row => row.status !== 'met');
  return <section className="calculation-requirements">
    <h3>Equipment and gem requirements</h3>
    {!rows.length && <p>No gear or gem requirements.</p>}
    {pending.map(row => <div className="requirement-issue" key={row.sourceId}>
      <strong>{humanize(row.slot)} · {row.status}</strong>
      <span>{row.itemId ?? row.sourceId}</span>
      {Object.entries(row.deficits).map(([key, value]) =>
        <span key={key}>{humanize(key)} short by {format(value)}</span>)}
      {row.reasons.map((reason, index) => <p key={index}>{reason}</p>)}
    </div>)}
    {met.length > 0 && <details className="poe2-calc-breakdown">
      <summary>{met.length} of {rows.length} requirements met</summary>
      {met.map(row => <p key={row.sourceId}>
        {humanize(row.slot)} · {row.itemId ?? row.sourceId} {row.reasons.join(' ')}
      </p>)}
    </details>}
  </section>;
}

function MetricDetails({ evaluation, id, label, reason, breakdown }: {
  evaluation?: Evaluation;
  id: string;
  label: string;
  reason?: string;
  breakdown?: Poe2Breakdown;
}) {
  const [open, setOpen] = useState(false);
  const note = metricNote(evaluation, id);
  const validity = evaluation?.result.validity[id]?.status;
  const status = validity && validity !== 'verified' ? validity
    : note ? 'Preview only' : reason ? 'See limits' : '';
  if (!evaluation && !status && !breakdown) return null;
  return <details className="poe2-metric-details" data-compact={!status}
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary title={status || label + ' breakdown'}>
      <span className="sr-only">{label} · </span>
      {status ? <span className="poe2-metric-limit">{status}</span> : <>
        <span className="sr-only">Breakdown</span>
        <ChevronDown size={15} aria-hidden="true" />
      </>}
    </summary>
    {reason && <p>{reason}</p>}
    {open && evaluation && <MetricEvidence evaluation={evaluation} metricId={id}/>}
  </details>;
}

function PersistentScenario({ component, id }: { component: PersistentComponent; id: string }) {
  const [events, setEvents] = useState('');
  const [amount, setAmount] = useState('');
  const [charges, setCharges] = useState('');
  const energy = component.kind === 'energy';
  const trigger = energy ? component.trigger : undefined;
  const charm = trigger?.unit === 'charm charge';
  const cycle = trigger && events && amount && (!charm || charges) ?
    triggerThreshold(component, Number(amount), Number(events), charm ? Number(charges) : 1) : undefined;
  const count = !energy && events && amount ?
    projectilePopulation(component, Number(events), Number(amount)) : undefined;
  return <details className="poe2-calc-breakdown" style={{ overflowWrap: 'anywhere' }}>
    <summary>{id} · {energy ? 'Energy gain' : 'Summon limit'}</summary>
    <p>Base scenario with gem quality. Assumes the skill is active and excludes external modifiers.</p>
    {energy ? <>
      <p>Level +{component.levelPercent}% and quality +{component.qualityPercent}% give {component.increased}% increased Energy gained.</p>
      {trigger && <>
        <p>({trigger.baseCenti} + {trigger.qualityCenti}) centienergy × (1 + {component.increased}%)
          {' '}gives {trigger.centiPerEvent / 100} Energy per {trigger.unit}.</p>
        <p>{trigger.child} · {trigger.msPerEnergy} ms per maximum Energy. {trigger.free ? 'Supported skills cost nothing.' : 'Child costs unverified.'}
          {' '}Count full Energy resets from empty. Child availability, cooldowns and DPS remain separate.</p>
      </>}
    </> : <>
      <p>{component.actor} · limit {component.base} + {component.qualityBonus} = {component.limit}.
        {' '}Up to {component.perCast} per self-cast Fire spell. Duration {component.lifetimeMs / 1000} s.</p>
      {component.radiusDm && <p>Fire area spells summon one per {component.radiusDm / 10} metres of radius.</p>}
      <p>Count only Fire projectile spells with simultaneous hits per cast, no deaths and no earlier summons in the window. Summoned damage is unavailable.</p>
    </>}
    {(!energy || trigger) && <>
      <div className="poe2-calc-scenario">
        <label>{energy ? charm ? 'Charm uses' : 'Blocks' : 'Casts in the last ' + component.lifetimeMs / 1000 + ' s'}
          <Input type="number" min={0} step={1} value={events} onChange={e => setEvents(e.target.value)} /></label>
        <label>{energy ? 'Total socketed spell cast time (ms)' : 'Hits per cast'}
          <Input type="number" min={energy ? 1 : 0} step={1} value={amount} onChange={e => setAmount(e.target.value)} /></label>
        {charm && <label>Charges per use<Input type="number" min={1} step={1} value={charges} onChange={e => setCharges(e.target.value)} /></label>}
      </div>
      <p role="status">{cycle ? 'Maximum ' + cycle.maximum + ' Energy · ' + cycle.eventsPerTrigger + ' events per reset · ' +
        cycle.crossings + ' resets · ' + cycle.remaining + ' Energy left' : count !== undefined ? count + ' active summons' :
        energy ? 'Supply whole counts. Energy thresholds must be whole and each gain must resolve to whole centienergy.'
          : 'Enter nonnegative whole counts for casts and hits.'}</p>
    </>}
  </details>;
}

/** The sheet, slot picker and full calculations all inspect this exact evaluation. */
export function useCharacterEvaluation({ build, active }: Pick<Props, 'build' | 'active'>) {
  const { encounter } = useLab();
  const [hitAmount, setHitAmount] = useState('1000');
  const [hitType, setHitType] = useState<Poe2DamageType>('physical');
  const resistancePenalty = String(encounter.penalty);
  const [snapshot, setSnapshot] = useState<{
    data: Poe2CalculationData;
    sourceIssues: string[];
  }>();
  useEffect(() => {
    if (!active || snapshot) return;
    let alive = true;
    Promise.all([
      readSource('/poe2/tree/tree.json'),
      readSource('/poe2/skills/data.json'),
      readSource('/poe2/items/items.json', value =>
        isRecord(value) && Array.isArray(value.bases) && Array.isArray(value.uniques)),
      readSource('/poe2/character/classes.json', value =>
        isRecord(value) && value.game === 'poe2' && Array.isArray(value.classes) &&
        value.classes.every(row => isRecord(row) && typeof row.name === 'string' &&
          typeof row.treeIndex === 'number' && Array.isArray(row.ascendancies))),
      readSource('/poe2/augments/index.json'),
    ]).then(([tree, skills, items, characters, augments]) => {
      if (!alive) return;
      setSnapshot({
        data: {
          tree: tree.value, skills: skills.value, items: items.value,
          characters: characters.value, augments: augments.value,
          snapshotId: poe2SnapshotVersion, patch: poe2Patch,
        },
        sourceIssues: [tree, skills, items, characters, augments].flatMap(row =>
          row.error ? [row.error] : []),
      });
    });
    return () => { alive = false; };
  }, [active, snapshot]);

  const data = snapshot?.data;
  const validHit = hitAmount.trim() !== '' && Number.isFinite(Number(hitAmount)) && Number(hitAmount) >= 0 && Number(hitAmount) <= 1e9;
  const validPenalty = resistancePenalty.trim() !== '' && Number.isFinite(Number(resistancePenalty)) && Number(resistancePenalty) >= -200 && Number(resistancePenalty) <= 0;
  const evaluation = useMemo(() => {
    if (!active || !data) return undefined;
    const scenario = validHit && Number(hitAmount) > 0 ? { damage: { [hitType]: Number(hitAmount) } } : undefined;
    const inputBuild = validPenalty
      ? { ...build, calculation: { ...((build.calculation && typeof build.calculation === 'object') ? build.calculation as Record<string, unknown> : {}), resistancePenalty: Number(resistancePenalty) } }
      : build;
    try {
      return evaluateBuild(inputBuild, data, encounter.penalty, encounter.enemy, scenario, encounter);
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) } as const;
    }
  }, [active, build, data, hitAmount, hitType, validHit, resistancePenalty, validPenalty, encounter]);


  return {
    data, loading: !snapshot, sourceIssues: snapshot?.sourceIssues ?? [],
    retry: () => setSnapshot(undefined),
    hitAmount, hitType, setHitAmount, setHitType, validHit, validPenalty,
    evaluated: evaluation && !('error' in evaluation) ? evaluation : undefined,
    failure: evaluation && 'error' in evaluation ? evaluation.error : undefined,
  };
}

export default function Calculations({ build, active, sheet }: Pick<Props, 'build' | 'active'> & {
  sheet: ReturnType<typeof useCharacterEvaluation>;
}) {
  const lab=useLab()
  const {encounter,setEncounter}=lab
  const [presetName,setPresetName]=useState('')
  const [presetStatus,setPresetStatus]=useState('')
  const resistancePenalty=String(encounter.penalty)
  const setResistancePenalty=(value:string)=>setEncounter({...encounter,penalty:Number(value)})
  const setEnemyContext=(key:'accuracy'|'evasion'|'distanceMeters',value:string)=>setEncounter({...encounter,[key]:value.trim()===''?undefined:Number(value)})
  const { data, loading, sourceIssues, hitAmount, hitType, setHitAmount, setHitType,
    validHit, validPenalty, evaluated, failure } = sheet;
  if (!active) return null;
  const calculation = evaluated?.result;
  const provider = evaluated?.provider;
  const offenceEligible = evaluated ? evaluateBuildMetricEligibility(evaluated, 'offence.dps').status === 'eligible' : false;
  const diagnostics = calculation?.diagnostics ?? [];
  const hasBaseResources = Object.values(calculation?.resources ?? {}).some(metric => metric.value !== null);
  const isPartial = calculation?.status === 'partial' || diagnostics.length > 0 || !hasBaseResources || sourceIssues.length > 0;
  const traces = evaluated?.input.sources.flatMap(source => source.modifiers.flatMap(modifier =>
    modifier.hitTrace ? [modifier.hitTrace] : [])) ?? [];
  const missingState = traces.some(trace => trace.state === 'unknown' && trace.percent !== 0);
  const offence = missingState ? undefined : calculation?.offence;
  const singleEvent = evaluated?.input.skill?.mechanicProfile?.singleEventOnly === true;
  const timing = evaluated?.input.componentTiming;
  const armourBreak = evaluated?.input.armourBreak;
  const selectedSkill = resolveSelectedSkillGroup(build.poe2Skills, evaluated?.input.weaponSet ?? Number(build.weaponSet ?? 1));
  const skillName = typeof selectedSkill?.name === 'string' ? selectedSkill.name : 'Selected skill';

  return <div className="poe2-calculations" aria-label="PoE 2 build calculations">
    <header className="poe2-calculations-header">
      <h2>Calculations</h2>
      <Button size="sm" variant="ghost" onClick={event => {
        const target = event.currentTarget.closest('.poe2-calculations')?.querySelector<HTMLElement>('.calculation-diagnostics');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'center' });
      }} aria-label="Review diagnostics and assumptions" className={`poe2-calc-status ${isPartial ? 'is-partial' : 'is-subset'}`}>
        {failure ? 'Unavailable' : loading ? 'Loading…' : isPartial ? 'Partial results' : 'Supported subset'}
        {diagnostics.length > 0 && <span>· {diagnostics.length} unresolved</span>}
        <ArrowRight size={14}/>
      </Button>
    </header>

    <div className="calculation-tools">
      <EncounterLab data={data} />
      <SourceBreakdown evaluation={evaluated} data={data} />
    </div>
    <div className="poe2-calculation-grid">
      <Panel title="Resources and defences">
        <div className="poe2-calc-metrics">
          {corePools.map(({ id, label }) => {
            const metric = calculation?.resources[id];
            return <div className="poe2-calc-metric" key={id}>
              <span>{label}</span>
              <strong>{metric?.value === null || metric?.value === undefined ? '—' : format(metric.value)}</strong>
              <MetricDetails evaluation={evaluated} id={'resources.' + id} label={label}
                reason={metric?.reason} breakdown={metric?.breakdown} />
            </div>;
          })}
        </div>
        <div className="poe2-calc-resistances">
          <div className="poe2-resistance-heading">
            <h3>Resistances</h3>
            <small>{validPenalty ? 'Campaign penalty ' + resistancePenalty + '%' : 'Check campaign penalty'}</small>
          </div>
          <div className="poe2-calc-resistance-grid resistance-values">{Object.entries(calculation?.resistances ?? {}).map(([type, value]) =>
            <div key={type} data-element={type}><span>{type}</span><strong>{format(value.effective)}%</strong><small>uncapped {format(value.uncapped)}% · max {format(value.maximum)}%</small>
              <MetricDetails evaluation={evaluated} id={'resistances.' + type} label={type} />
            </div>,
          )}</div>
          <h3>Attributes and hit ratings</h3>
          <div className="poe2-calc-resistance-grid">
            {(['strength', 'dexterity', 'intelligence'] as const).map(attribute => <div key={attribute}>
              <span>{attribute}</span><strong>{format(calculation?.attributes[attribute].value)}</strong>
              <MetricDetails evaluation={evaluated} id={'attributes.' + attribute} label={attribute}
                breakdown={calculation?.attributes[attribute].breakdown} />
            </div>)}
            {([
              ['playerAccuracy', 'Player Accuracy', ''],
              ['playerEvasion', 'Player Evasion', ''],
              ['outgoingChanceToHit', 'Outgoing chance to hit', '%'],
              ['chanceToEvadeIncomingHit', 'Incoming chance to evade', '%'],
            ] as const).map(([id, label, unit]) => {
              const metric = calculation?.defences[id];
              return <div key={id}>
                <span>{label}</span><strong>{format(metric?.value)}{metric?.value != null && unit}</strong>
                <MetricDetails evaluation={evaluated} id={'defences.' + id} label={label} reason={metric?.reason} />
              </div>;
            })}
          </div>
          <h3>Spirit reservation</h3>
          {evaluated?.input.reservationGroups?.map(group => group.enabled && group.component &&
            <PersistentScenario key={JSON.stringify([group.sourceId, group.statSetId, group.level, group.component])}
              component={group.component} id={group.statSetId ?? group.skillId} />)}
          <p>Reserved {format(calculation?.reservation.used.value)} / {format(calculation?.reservation.capacity.value)} Spirit · remaining {format(calculation?.reservation.remaining.value)}</p>
          {metricNote(evaluated, 'reservation.remaining') && <small>{metricNote(evaluated, 'reservation.remaining')}</small>}
          {calculation?.reservation.used.reason && <small>{calculation.reservation.used.reason}</small>}
          {calculation?.reservation.groups.map(group => <p key={group.sourceId}>{group.name ?? group.skillId} · level {group.level} · {format(group.cost)} Spirit{group.reason ? ` · ${group.reason}` : ''}</p>)}
          {calculation && <Requirements rows={calculation.requirements} />}
        </div>
      </Panel>

      <Panel title="Offence" description={selectedSkill ? "DPS excludes unresolved components." : undefined}>
        {missingState && <p className="poe2-calc-assumption">{metricNote(evaluated, 'offence.averageHit')}</p>}
        {evaluated && <DotWindow evaluation={evaluated}/>}
        {offence ? <>
          <div className="poe2-calc-offence-summary"><div><span>{offence.skillName ?? skillName}</span><strong>{singleEvent ? 'Single hit · sustained DPS unavailable' :
              format(offence.dps) + (offenceEligible ? ' verified hit DPS' : ' provisional hit-DPS subtotal')}</strong></div>
            <dl><div><dt>{singleEvent ? 'Provisional expected hit' : 'Expected hit per activation'}</dt><dd>{format(offence.averageHit)}</dd></div><div><dt>Rate</dt><dd>{offence.rate === null ? 'Unavailable' : format(offence.rate) + '/s'}</dd></div>
              <div><dt>Chance to hit</dt><dd>{offence.chanceToHit === null ? 'Not supplied' : `${format(offence.chanceToHit)}%`}</dd></div>
              <div><dt>Critical chance</dt><dd>{offence.criticalChance === null ? 'Not supplied' : `${format(offence.criticalChance)}%`}</dd></div>
              <div><dt>Upfront Mana cost</dt><dd>{calculation?.skillManaCost.value == null ? 'Unavailable' : format(calculation.skillManaCost.value)}</dd></div></dl>
          </div>
          {!offenceEligible && <p className="poe2-calc-assumption">{singleEvent ? 'Combo, placement and triggering hits determine timing.' : 'Provisional DPS is excluded from comparisons and recommendations.'} {metricNote(evaluated, 'offence.dps')}</p>}
          {offence.chanceToHit === null && <p className="poe2-calc-assumption">Hit chance unavailable. DPS excludes misses and cannot verify a gain.</p>}
          <div className="poe2-calc-damage-table"><strong>Average damage by type</strong>{damageTypes.map(type =>
            <div key={type}><span>{type}</span><span>{format(offence.damage[type].min)}–{format(offence.damage[type].max)}</span><strong>{format(offence.damage[type].average)}</strong></div>,
          )}</div>
        </> : !missingState && evaluated?.input.effectWindow?.id !== 'ContagionPlayer' && <div className="poe2-calc-empty">
          <SkillsIcon size={18} aria-hidden />
          <span>{selectedSkill?.skillId === 'Metadata/Items/Gem/SkillGemTempestBell' && (selectedSkill.skillPart ?? 1) === 1
            ? 'Placement has no independent damage roll. Choose Impact or Shockwave in Skills to inspect one hit.'
            : selectedSkill ? `Missing base damage or timing for ${skillName} in local data.` : 'Choose a skill group to see damage.'}</span>
          <Button asChild size="sm" variant="outline"><a href="#skills">Skills <ArrowRight size={14}/></a></Button>
        </div>}
        {evaluated && offence && <>
          <DamageEvent evaluation={evaluated}/>
          <TimedActions evaluation={evaluated} key={JSON.stringify([evaluated.context.groupId,
            evaluated.context.skillId, evaluated.input.weaponSet, evaluated.result.resources.mana.value,
            evaluated.result.skillManaCost.value])}/>
        </>}
        {armourBreak && <details className="poe2-calc-breakdown" style={{overflowWrap:'anywhere'}}>
          <summary>Armour break per landed hit · {format(armourBreak.unrounded)} before rounding</summary>
          <p>{armourBreak.id} · level {armourBreak.level} · base {armourBreak.base} from apply_X_armour_break_on_hit</p>
          <p>{armourBreak.qualityId} · truncate({armourBreak.coefficient} × {armourBreak.quality} / 1,000)
            {' '}· {armourBreak.increased}% increased · {armourBreak.more}% more</p>
          {armourBreak.support && <p>{armourBreak.support.id} · {armourBreak.support.more}% more Armour broken</p>}
          <p>Applied after the hit. This component excludes other modifiers, remaining enemy Armour,
            rounding and effects on subsequent hits.</p>
        </details>}
        {evaluated?.input.componentSelections && <SelectedComponents catalog={data?.skills}
          selections={evaluated.input.componentSelections} weaponSet={evaluated.input.weaponSet} />}
        {evaluated?.input.effectWindow && <EffectWindow key={JSON.stringify(evaluated.input.effectWindow)}
          value={evaluated.input.effectWindow} />}
        {evaluated?.input.actionLimits?.terms.map(term => <ActionWindow
          key={JSON.stringify([evaluated.input.actionLimits?.id, evaluated.input.actionLimits?.level, term])}
          component={evaluated.input.actionLimits!.id} level={evaluated.input.actionLimits!.level} term={term} />)}
        {timing && <details className="poe2-calc-breakdown">
          <summary>Base timing · level {timing.level}</summary>
          <p>{timing.id} · before equipment and support effects</p>
          {timing.terms.map(term => <div key={term.id}>
            <strong>{term.label} · {Number(term.seconds.toFixed(5))} s</strong>
            <p><code style={{ overflowWrap: 'anywhere' }}>{term.id}</code> · {term.rawMs} ms</p>
            {term.quality !== undefined && <p>Recovery +{term.increasedRecovery}% from {term.quality} quality × {term.coefficient} / 1,000, truncated.
              {' '}{term.storedUses === 1 ? 'One use, rounded up to a 33 ms tick.' : `${term.storedUses} stored uses, unrounded recharge.`}</p>}
          </div>)}
        </details>}
        {offenceEligible && offence?.delivery && <details className="poe2-calc-breakdown">
          <summary>Hit scenario · {offence.delivery.hitsPerUse} hits per use on one target</summary>
          <p>{format(offence.averageHit)} expected damage per hit × {offence.delivery.hitsPerUse} = {format(offence.delivery.damagePerUse)} per use</p>
          <p>{format(offence.delivery.damagePerUse)} × {format(offence.rate)} uses/s = {format(offence.delivery.scenarioDps)} scenario DPS</p>
        </details>}
        {traces.map(trace => <details className="poe2-calc-breakdown" key={trace.rule}>
          <summary>{trace.condition} · {trace.state === 'unknown' ? 'Unspecified' : trace.state ? 'Yes' : 'No'}</summary>
          <p>Selected hit · {trace.component}</p>
          <code style={{ overflowWrap: 'anywhere' }}>{trace.rule}</code>
          <ul>{trace.terms.map(term => <li key={term.section}>{term.section === 'static'
            ? `Base bonus +${term.raw}%`
            : `${term.section} · truncate(${term.raw} × ${trace.quality} / 1,000) = +${term.percent}%`}</li>)}</ul>
          <p>{trace.percent}% more damage · {trace.state === 'unknown' && trace.percent
            ? 'Choose Yes or No in encounter conditions to calculate the hit.'
            : `Applied multiplier ${format(trace.state === true ? 1 + trace.percent / 100 : 1)}×`}</p>
        </details>)}
      </Panel>

      <Panel title="Encounter settings">
        <label className="poe2-calc-inline-control">Campaign resistance penalty (%)
          <Input type="number" min="-200" max="0" step="1" value={resistancePenalty} aria-invalid={!validPenalty} onChange={event => setResistancePenalty(event.target.value)} />
        </label>
        <details className="poe2-calc-breakdown"><summary>Saved encounter presets · {lab.encounterPresets.length}/20</summary>
          <p>Presets apply only the campaign penalty and enemy resistance. Imported fields stay inactive.</p>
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
        {!validPenalty && <p className="poe2-calc-error">Enter a resistance penalty from −200% to 0%.</p>}
        <details className="poe2-calc-breakdown"><summary>Hit chance context</summary>
          <p>These session-only inputs supply enemy accuracy for incoming hits, target evasion for outgoing attacks, and your attack distance. Blank fields use any context saved with the build. Incoming hit chance uses the player rule; outgoing hit chance uses the monster rule. Encounter presets retain only campaign penalty and enemy resistance.</p>
          <div className="poe2-calc-scenario">
            <label>Enemy accuracy<Input type="number" min="0" max="1000000000" step="any" value={encounter.accuracy ?? ''} onChange={event=>setEnemyContext('accuracy',event.target.value)} /></label>
            <label>Target evasion<Input type="number" min="0" max="1000000000" step="any" value={encounter.evasion ?? ''} onChange={event=>setEnemyContext('evasion',event.target.value)} /></label>
            <label>Attack distance (m)<Input type="number" min="0" max="1000" step="any" value={encounter.distanceMeters ?? ''} onChange={event=>setEnemyContext('distanceMeters',event.target.value)} /></label>
          </div>
        </details>
        <details className="poe2-calc-breakdown"><summary>Target prerequisites</summary>
          <p>Session only. Unknown conditions stay unresolved.</p>
          <div className="poe2-calc-scenario">
            <TargetCullingContext value={encounter.targetInCullingRange}
              onChange={targetInCullingRange=>setEncounter({...encounter,targetInCullingRange})}
              noOtherTargets={encounter.noOtherTargets}
              onNoOtherTargetsChange={noOtherTargets=>setEncounter({...encounter,noOtherTargets})} />
          </div>
        </details>
        {selectedSkill?.skillId === 'Metadata/Items/Gem/SkillGemTempestBell' &&
          <BellSequence build={build} tree={data?.tree} apply={bellHitsTaken =>
            setEncounter({ ...encounter, supportCombat: { ...encounter.supportCombat, bellHitsTaken } })}/>}
        <SupportCombatContextFields value={encounter.supportCombat??{}}
          onChange={supportCombat=>setEncounter({...encounter,supportCombat})} />
      </Panel>

      <Panel title="Incoming hit" description="Preview only. Your build stays unchanged.">
        <div className="poe2-calc-scenario">
          <label>Hit damage<Input type="number" min="0" max="1000000000" step="any" value={hitAmount} aria-invalid={!validHit} onChange={event => setHitAmount(event.target.value)} /></label>
          <label>Damage type<SpringSelect aria-label="Incoming hit damage type" value={hitType} onChange={event => setHitType(event.target.value as Poe2DamageType)}>{damageTypes.map(type => <option key={type} value={type}>{type[0]!.toUpperCase() + type.slice(1)}</option>)}</SpringSelect></label>
        </div>
        <Combat data={data} evaluation={evaluated} amount={validHit?Number(hitAmount):NaN} type={hitType} penalty={validPenalty?Number(resistancePenalty):NaN} restore={(n,t,p)=>{setHitAmount(String(n));setHitType(t);setResistancePenalty(String(p))}}/>
        {!validHit && <p className="poe2-calc-error">Enter damage from 0 to 1,000,000,000.</p>}
        {calculation?.incomingHit && <dl className="poe2-calc-hit-result"><div><dt>Damage before defences</dt><dd>{format(calculation.incomingHit.raw)}</dd></div><div><dt>After supported defences</dt><dd>{format(calculation.incomingHit.afterDefences)}</dd></div>
          {damageTypes.map(type => <div key={type}><dt>{type}</dt><dd>{format(calculation.incomingHit!.byType[type].afterDefences)}</dd></div>)}
          {calculation.incomingHit.lifeRecoup && <div>
            <dt>Base Life recoup over time ({calculation.incomingHit.lifeRecoup.percent}% of {format(calculation.incomingHit.lifeRecoup.prevented)} physical prevented)</dt>
            <dd>{format(calculation.incomingHit.lifeRecoup.amount)}</dd>
          </div>}</dl>}
      </Panel>

      <Panel title="Diagnostics and assumptions" className="calculation-diagnostics" tabIndex={-1}>
        <p className="poe2-calc-assumption" role="status">
          Companion independent TypeScript engine · {provider ? provider.id + ' v' + provider.version : 'calculation unavailable'} · {data?.patch}
        </p>
        {loading && <p role="status">Loading pinned local PoE 2 calculation data…</p>}
        {sourceIssues.length > 0 && <div className="poe2-calc-source-issues" role="status"><strong>Some local sources could not be loaded.</strong><ul>{sourceIssues.map(issue => <li key={issue}>{issue}</li>)}</ul></div>}
        {failure && <p className="poe2-calc-error" role="alert">Calculation unavailable: {failure}</p>}
        {diagnostics.length > 0 ? <Diagnostics rows={diagnostics} />
          : calculation && !loading && <p>No unresolved effects reported for these inputs.</p>}
        {!!calculation?.assumptions.length && <details className="poe2-calc-breakdown">
          <summary>Assumptions · {calculation.assumptions.length}</summary>
          {calculation.assumptions.map(assumption => <p className="poe2-calc-assumption" key={assumption}>{assumption}</p>)}
        </details>}
      </Panel>
    </div>
  </div>;
}
