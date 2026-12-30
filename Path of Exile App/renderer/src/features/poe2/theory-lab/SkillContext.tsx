import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SlidersHorizontal } from '@/components/ui/icons';
import type { SkillRecord } from '../theory-data';
import type { Build } from '../platform';
import { SkillDossier } from './dossier-view';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import {
  hasDarknessProjectileOption, hasFlickerStrikeChargeOption, hasFrenzyChargeOption,
  hasFrostboltOriginOption, hasFrostboltTargetOptions, hasHexblastScenario, hasMinionCountOption,
  hasSalvoSealOption, hasStealthProjectileOption, projectileHitLimit, skillInfusionOptions, socketedSkillKind,
} from '../skills-model';
import './skill-context.css';

type ContextChange = Record<string, unknown>;

function partLabel(part: { label?: string; id: string }) {
  return [...new Set(part.label?.split(' · '))].join(' · ') || part.id;
}

function BooleanCondition({ label, value, onChange }: { label: string; value: unknown; onChange: (value: boolean | undefined) => void }) {
  return <label>{label}<Select aria-label={label} value={typeof value === 'boolean' ? value ? 'yes' : 'no' : ''}
    onChange={event => onChange(event.target.value === '' ? undefined : event.target.value === 'yes')}>
    <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
  </Select></label>;
}

function IntegerCondition({ label, value, min = 0, max = Number.MAX_SAFE_INTEGER, optional = true, onChange }: {
  label: string; value: unknown; min?: number; max?: number; optional?: boolean; onChange: (value: number | undefined) => void;
}) {
  return <label>{label}<Input aria-label={label} type="number" min={min} max={max} step="1" placeholder={optional ? 'Unknown' : undefined}
    value={typeof value === 'number' && Number.isSafeInteger(value) ? value : ''} onChange={event => {
      if (event.target.value === '' && optional) onChange(undefined);
      else if (Number.isSafeInteger(event.target.valueAsNumber) && event.target.valueAsNumber >= min && event.target.valueAsNumber <= max) onChange(event.target.valueAsNumber);
    }}/></label>;
}

function IntegerChoice({ label, value, min, max, onChange }: { label: string; value: unknown; min: number; max: number; onChange: (value: number | undefined) => void }) {
  return <label>{label}<Select aria-label={label} value={typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? String(value) : ''}
    onChange={event => onChange(event.target.value ? Number(event.target.value) : undefined)}>
      <option value="">Unknown</option>{Array.from({ length: max - min + 1 }, (_, index) => index + min).map(value => <option key={value} value={String(value)}>{value}</option>)}
    </Select></label>;
}

/** Stage exact source grant and condition choices into the existing experiment group. */
export function SkillContext({ skill, group, build, onStage }: {
  skill: SkillRecord; group: SkillGroupSave; build?: Build; onStage: (replacement: SkillGroupSave, label: string) => void;
}) {
  const identity = `${skill.id}:${group.groupId ?? ''}:${group.weaponSet ?? 1}`;
  const [draft, setDraft] = useState<{ identity: string; changes: ContextChange }>({ identity, changes: {} });
  const changes = draft.identity === identity ? draft.changes : {};
  const effective = { ...group, ...changes };
  const definitions = skill.skillDefinitions.filter(definition => !definition.supportRules && definition.statSets.length > 0);
  const definitionId = typeof effective.skillDefinitionId === 'string' ? effective.skillDefinitionId : '';
  const primary = definitions.find(definition => definition.primary) ?? definitions[0];
  const definition = definitionId ? definitions.find(definition => definition.id === definitionId) : primary;
  const parts = definition?.statSets ?? [];
  const partId = typeof effective.statSetId === 'string' ? effective.statSetId
    : typeof effective.skillPart === 'number' ? parts[effective.skillPart - 1]?.id ?? '' : '';
  const selectedPart = parts.find(part => part.id === partId);
  const inconsistent = !!definitionId && !definition || !!partId && !selectedPart || typeof effective.skillPart === 'number' &&
    (!Number.isInteger(effective.skillPart) || effective.skillPart < 1 || effective.skillPart > Math.min(100, parts.length) ||
      !!selectedPart && parts[effective.skillPart - 1] !== selectedPart);
  const maxLevel = skill.maxLevel ?? 40;
  const invalidLevel = typeof effective.level !== 'number' || !Number.isSafeInteger(effective.level) || effective.level < 1 || effective.level > maxLevel;
  const invalidQuality = (skill.qualityApplicable || effective.quality !== undefined) && (typeof effective.quality !== 'number' || !Number.isSafeInteger(effective.quality) || effective.quality < 0 || effective.quality > skill.maxQuality);
  const resolvedPart = selectedPart ?? (!partId && parts.length === 1 ? parts[0] : undefined);
  const levelUnavailable = !!resolvedPart && !resolvedPart.levels.some(row => row.level === effective.level);
  const infusionOptions = skillInfusionOptions(skill);
  const projectileLimit = projectileHitLimit(skill);
  const hexblast = hasHexblastScenario(skill);
  const boneCage = skill.skillDefinitions.some(row => row.id === 'bone_cage');
  const socketKind = socketedSkillKind(skill.id);
  const boolFields: Array<readonly [string, string]> = [];
  if (boneCage) boolFields.push(['boneCageSingleSpike', 'One spike hits the target per cast']);
  if (hexblast) boolFields.push(['hexblastIsolatedTarget', 'Only one cursed target'], ['hexblastCurseReapplied', 'Curse reapplied before every cast']);
  if (hasFrostboltTargetOptions(skill)) boolFields.push(['firstEnemyHit', 'First enemy hit by Frostbolt'], ['terrainExplosionHitsTarget', 'Terrain explosion hits target']);
  if (hasStealthProjectileOption(skill)) boolFields.push(['fromStealth', 'Used from Stealth']);
  const numberFields: Array<readonly [string, string]> = [];
  if (hasMinionCountOption(skill)) numberFields.push(['activeMinionCount', 'Active minions']);
  if (hasFrenzyChargeOption(skill)) numberFields.push(['frenzyCharges', 'Frenzy Charges before use']);
  if (hasFlickerStrikeChargeOption(skill)) numberFields.push(['powerCharges', 'Power Charges before use']);
  if (hasDarknessProjectileOption(skill)) numberFields.push(['darknessSpent', 'Darkness spent']);
  const hasSeals = hasSalvoSealOption(skill);
  const hasNova = hasFrostboltOriginOption(skill);
  const hasConditions = boolFields.length || numberFields.length || infusionOptions.length || hasSeals || hasNova || projectileLimit !== undefined;
  const pending = Object.entries(changes).filter(([key, value]) => group[key] !== value).length;

  function update(next: ContextChange) {
    setDraft(previous => ({ identity, changes: { ...(previous.identity === identity ? previous.changes : {}), ...next } }));
  }
  function stage() {
    if (!pending || inconsistent || invalidLevel || invalidQuality || levelUnavailable) return;
    const replacement = { ...group };
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) delete replacement[key];
      else replacement[key] = value;
    }
    onStage(replacement, `${skill.name} · skill context`);
    setDraft({ identity, changes: {} });
  }

  return <details className="theory-skill-context">
    <summary><SlidersHorizontal size={16} aria-hidden="true"/><strong>Skill context and conditions</strong><span>{pending ? `${pending} pending` :
      parts.length === 1 ? 'Primary effect' : resolvedPart ?
        [...new Set(resolvedPart.label?.split(' · ').filter(word => word !== 'Base'))].join(' · ') || 'Part ' + (parts.indexOf(resolvedPart) + 1) : 'Select a part'}</span></summary>
    <div className="theory-skill-context-body">
      <div className="theory-skill-context-grid">
        <IntegerCondition label="Skill level" value={effective.level} min={1} max={maxLevel} optional={false} onChange={value => update({ level: value })}/>
        {skill.qualityApplicable && <IntegerCondition label="Quality (%)" value={effective.quality} max={skill.maxQuality} optional={false} onChange={value => update({ quality: value })}/>}
        <label>Granted skill definition<Select aria-label="Granted skill definition" value={definitionId} onChange={event => update({ skillDefinitionId: event.target.value || undefined, statSetId: undefined, skillPart: undefined })}>
          <option value="">Source primary{primary ? ` · ${primary.displayName || primary.id}` : ''}</option>
          {definitionId && !definition && <option value={definitionId}>Unavailable source definition · {definitionId}</option>}
          {definitions.map(row => <option key={row.id} value={row.id}>{row.displayName || row.id} · {row.id}</option>)}
        </Select></label>
        <label>Source skill part<Select aria-label="Source skill part" value={partId} disabled={!parts.length} onChange={event => {
          const selected = parts.findIndex(row => row.id === event.target.value);
          if (selected < 0) update({ statSetId: undefined, skillPart: undefined });
          else if (selected < 100 && definition) update({ skillDefinitionId: definition.id, statSetId: parts[selected].id, skillPart: selected + 1 });
        }}>
          <option value="">{parts.length === 1 ? `Source default · ${partLabel(parts[0])}` : 'Unspecified part'}</option>
          {partId && !selectedPart && <option value={partId}>Unavailable source part · {partId}</option>}
          {parts.slice(0,100).map((row,index) => <option key={row.id} value={row.id}>{index + 1} · {partLabel(row)}</option>)}
        </Select></label>
      </div>
      {definition && <details className="theory-skill-context-note">
        <summary>Source types{definition.weaponRestrictions.length > 0 && ' and weapons'}</summary>
        <p>{definition.types.join(', ') || 'Unavailable'}{definition.weaponRestrictions.length ? ` · Weapon ${definition.weaponRestrictions.join(', ')}` : ''}</p>
      </details>}
      {inconsistent && <p role="alert" className="theory-skill-context-warning">The saved definition and part selection are inconsistent or unavailable. Choose a source definition and matching part before staging.</p>}
      {levelUnavailable && <p role="alert" className="theory-skill-context-warning">Level {String(effective.level)} has no source row for this part.</p>}
      {invalidLevel && <p role="alert" className="theory-skill-context-warning">Choose a valid gem level from 1–{maxLevel}.</p>}
      {invalidQuality && <p role="alert" className="theory-skill-context-warning">Choose a valid gem quality from 0–{skill.maxQuality}%.</p>}
      {!partId && parts.length > 1 && <p className="theory-skill-context-warning">This definition has multiple source parts. Select one to make the calculation context explicit.</p>}
      {hasConditions ? <section className="theory-skill-context-conditions" aria-label="Skill scenario inputs"><h4>Scenario inputs</h4><div className="theory-skill-context-grid">
        {!!infusionOptions.length && <label>Consumed infusion<Select aria-label="Consumed infusion" value={typeof effective.skillInfusion === 'string' ? effective.skillInfusion : ''} onChange={event => update({ skillInfusion: event.target.value || undefined })}>
          <option value="">Unknown</option>{infusionOptions.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
        </Select></label>}
        {hasNova && <label>Nova origin<Select aria-label="Nova origin" value={typeof effective.nearFrostbolt === 'boolean' ? effective.nearFrostbolt ? 'frostbolt' : 'player' : ''} onChange={event => update({ nearFrostbolt: event.target.value === '' ? undefined : event.target.value === 'frostbolt' })}>
          <option value="">Unknown</option><option value="player">Player</option><option value="frostbolt">Frostbolt</option>
        </Select></label>}
        {boolFields.map(([key,label]) => <BooleanCondition key={key} label={label} value={effective[key]} onChange={value => update({ [key]: value })}/>)}
        {hexblast && <label>Curse duration expired<Select aria-label="Curse duration expired" value={typeof effective.hexblastCurseExpiredFraction === 'number' ? effective.hexblastCurseExpiredFraction >= .5 ? 'mature' : 'fresh' : ''} onChange={event => update({ hexblastCurseExpiredFraction: event.target.value === '' ? undefined : event.target.value === 'mature' ? .5 : 0 })}>
          <option value="">Unknown</option><option value="fresh">Less than half</option><option value="mature">At least half</option>
        </Select></label>}
        {numberFields.map(([key,label]) => <IntegerCondition key={key} label={label} value={effective[key]} onChange={value => update({ [key]: value })}/>)}
        {hasSeals && <IntegerChoice label="Seals before use" value={effective.seals} min={0} max={10} onChange={value => update({ seals: value })}/>}
        {projectileLimit !== undefined && <IntegerChoice label="Projectile hits" value={effective.projectileHits} min={1} max={projectileLimit} onChange={value => update({ projectileHits: value })}/>}
      </div>{hexblast && <p className="theory-skill-context-note">Hexblast requires zero quality for the supported calculation. Curse application time is excluded.</p>}</section>
      : <p className="theory-skill-context-note">No additional saved scenario inputs are exposed for this gem.</p>}
      {socketKind && <p className="theory-skill-context-note">Socketed {socketKind} skills: {Array.isArray(effective.socketedSkillIds) ? `${effective.socketedSkillIds.length} configured` : 'unknown'}. Use Skills to edit the actual socketed gem identities.</p>}
      <SkillDossier skill={skill} group={effective} build={build}/>
      <div className="theory-skill-context-actions"><Button disabled={!pending || inconsistent || invalidLevel || invalidQuality || levelUnavailable} onClick={stage}>Stage skill context</Button><Button variant="ghost" disabled={!pending} onClick={() => setDraft({ identity, changes: {} })}>Reset pending changes</Button>
        <span>Unknown choices remain unspecified in the experiment.</span></div>
    </div>
  </details>;
}
