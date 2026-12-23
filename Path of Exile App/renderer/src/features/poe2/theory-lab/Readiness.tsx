import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CircleAlert, ListChecks } from '@/components/ui/icons';
import { useCalculationData } from '../Comparison';
import { evaluateBuild } from '../evaluation';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import type { SkillGem, SkillsSnapshot, PoE2SkillGroup } from '../skills-types';
import { resolveSkillGroupDefinition, selectedSkillGroups, skillGroupWeaponSet } from '../selected-skill-group';
import { stagePassiveBudget } from './passive-context';
import './readiness-panel.css';

type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
const integer = (text: string, min: number, max: number) => text.trim() !== '' && Number.isSafeInteger(Number(text)) && Number(text) >= min && Number(text) <= max;
const nameOf = (itemId: string | undefined, gems: SkillGem[]) => gems.find(gem => gem.id === itemId)?.name ?? itemId;

function BudgetInput({ draft, tree, onStage }: { draft: Build; tree: unknown; onStage: (changes: Build, label: string) => void }) {
  const raw = record(draft.tree);
  const initial = (value: unknown) => raw?.pointBudgetProvenance === 'manual' && typeof value === 'number' ? String(value) : '';
  const [passive, setPassive] = useState(() => initial(raw?.passivePointBudget));
  const [ascendancy, setAscendancy] = useState(() => initial(raw?.ascendancyPointBudget));
  const [error, setError] = useState('');
  return <div className="readiness-action">
    <h4>Enter known point budgets</h4>
    <p>Supply the actual available passive and ascendancy totals. This records a manual planning budget and keeps canonical reward verification unresolved.</p>
    <div className="readiness-inputs"><label>Passive points<Input type="number" min={0} max={500} step={1} value={passive} placeholder="Unknown" onChange={event => setPassive(event.target.value)}/></label>
      <label>Ascendancy points<Input type="number" min={0} max={8} step={1} value={ascendancy} placeholder="Unknown" onChange={event => setAscendancy(event.target.value)}/></label>
      <Button variant="outline" disabled={!integer(passive,0,500) || !integer(ascendancy,0,8)} onClick={() => {
        const result = stagePassiveBudget(draft, tree, Number(passive), Number(ascendancy));
        if (result.changes) { onStage(result.changes, 'Manual trial point budget'); setError('Manual planning values staged.'); }
        else setError(result.error ?? 'Could not stage budget.');
      }}>Stage budget</Button></div>
    {error && <p role="status">{error}</p>}
  </div>;
}

function GroupSelection({ draft, groups, set, onStage }: { draft: Build; groups: Row[]; set: number; onStage: (changes: Build, label: string) => void }) {
  const [choice, setChoice] = useState('');
  const choices = groups.map((row,index) => ({ row,index })).filter(({row}) => skillGroupWeaponSet(row) === set && row.enabled !== false);
  return <div className="readiness-action"><h4>Select an enabled skill group</h4><p>The engine requires exactly one enabled selected group for weapon set {set}.</p>
    {choices.length ? <div className="readiness-inputs"><label>Skill group<Select value={choice} aria-label="Readiness skill group" onChange={event => setChoice(event.target.value)}><option value="">Choose saved group</option>{choices.map(({row,index}) => <option key={index} value={String(index)}>{String(row.name ?? row.skillId)}</option>)}</Select></label>
      <Button variant="outline" disabled={!choices.some(row => String(row.index) === choice)} onClick={() => {
        const chosen = choices.find(row => String(row.index) === choice)?.row;
        if (!chosen || !Array.isArray(draft.poe2Skills)) return;
        onStage({ poe2Skills: draft.poe2Skills.map(row => record(row) && skillGroupWeaponSet(row) === set ? { ...row, selected: row === chosen } : row) }, 'Select trial skill group');
      }}>Stage selected group</Button></div> : <p>Choose or create the skill group in the Experiment controls.</p>}
  </div>;
}

function SupportSettings({ support, group, draft, onStage }: { support: SkillGem; group: Row; draft: Build; onStage: (changes: Build, label: string) => void }) {
  const all = (record(group.supportMetadata) ?? {}) as NonNullable<PoE2SkillGroup['supportMetadata']>;
  const settings = all[support.id];
  const definitions = support.skillDefinitions.filter(row => row.supportRules);
  const parts = definitions.length === 1 ? definitions[0].statSets : [];
  const [partId, setPartId] = useState(settings?.statSetId ?? (parts.length === 1 ? parts[0].id : ''));
  const part = parts.find(row => row.id === partId);
  const levels = part?.levels.map(row => row.level) ?? [];
  const [level, setLevel] = useState(settings?.level !== undefined ? String(settings.level) : '');
  const [quality, setQuality] = useState(settings?.quality !== undefined ? String(settings.quality) : '');
  const valid = !!part && levels.includes(Number(level)) && level.trim() !== '' && integer(quality, 0, support.maxQuality);
  return <div className="readiness-action"><h4>{support.name} · actual support settings</h4>
    {settings?.verified === false && <p className="readiness-note">Imported compatibility remains unverified; entering source settings does not establish it.</p>}
    {!parts.length ? <p>The source support definition is ambiguous or unavailable.</p> : <div className="readiness-inputs">
      <label>Source stat set<Select value={partId} aria-label={`${support.name} source stat set`} onChange={event => {setPartId(event.target.value);setLevel('');}}><option value="">Choose source part</option>{parts.map(row => <option key={row.id} value={row.id}>{row.label || row.id}</option>)}</Select></label>
      <label>Level<Select value={levels.includes(Number(level)) && level !== '' ? level : ''} aria-label={`${support.name} level`} disabled={!part} onChange={event => setLevel(event.target.value)}><option value="">Unknown</option>{[...new Set(levels)].sort((a,b) => a-b).map(value => <option key={value} value={String(value)}>{value}</option>)}</Select></label>
      <label>Quality (%)<Input type="number" min={0} max={support.maxQuality} step={1} value={quality} placeholder="Unknown" aria-label={`${support.name} quality`} onChange={event => setQuality(event.target.value)}/></label>
      <Button variant="outline" disabled={!valid} onClick={() => {
        if (!valid || !Array.isArray(draft.poe2Skills)) return;
        const replacement = { ...group, supportMetadata: { ...all, [support.id]: { ...settings, level: Number(level), quality: Number(quality), statSetId: partId } } };
        onStage({ poe2Skills: draft.poe2Skills.map(row => row === group ? replacement : row) }, `Set ${support.name} context`);
      }}>Stage settings</Button>
    </div>}
  </div>;
}

function hasIncompleteSupport(support: SkillGem, metadata: PoE2SkillGroup['supportMetadata']) {
  const settings = metadata?.[support.id];
  if (settings?.enabled === false) return false;
  const definitions = support.skillDefinitions.filter(row => row.supportRules);
  const parts = definitions.length === 1 ? definitions[0].statSets : [];
  const part = settings?.statSetId ? parts.find(row => row.id === settings.statSetId) : parts.length === 1 ? parts[0] : undefined;
  return !part || !part.levels.some(row => row.level === settings?.level) || settings?.quality === undefined ||
    !Number.isSafeInteger(settings.quality) || settings.quality < 0 || settings.quality > support.maxQuality;
}

export function Readiness({ draft, onStage }: { draft: Build; onStage: (changes: Build, label: string) => void }) {
  const [open, setOpen] = useState(false);
  const { data, error } = useCalculationData(open);
  const { encounter } = useLab();
  const validEncounter = Number.isFinite(encounter.penalty) && encounter.penalty >= -200 && encounter.penalty <= 0 &&
    Number.isFinite(encounter.enemy) && encounter.enemy >= -100 && encounter.enemy <= 100;
  const evaluated = useMemo(() => {
    if (!data || !open || !validEncounter) return undefined;
    try { return { value: evaluateBuild(draft, data, encounter.penalty, encounter.enemy, undefined, encounter) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [data, open, validEncounter, draft, encounter]);
  const evaluation = evaluated?.value;
  const gems = (data?.skills as SkillsSnapshot | undefined)?.gems ?? [];
  const groups = Array.isArray(draft.poe2Skills) ? draft.poe2Skills.filter((row): row is Row => !!record(row)) : [];
  const set = evaluation?.input.weaponSet ?? (draft.weaponSet === 2 || draft.weaponSet === 3 ? draft.weaponSet : 1);
  const selected = selectedSkillGroups(groups, set);
  const current = selected.length === 1 ? selected[0] : undefined;
  const context = current ? resolveSkillGroupDefinition(current, data?.skills) : undefined;
  const skill = current ? gems.find(gem => gem.id === current.skillId) : undefined;
  const groupMetadata = current?.supportMetadata as PoE2SkillGroup['supportMetadata'];
  const incompleteSupports = skill && current && Array.isArray(current.supports) ? [...new Set(current.supports)].flatMap(id => {
    const support = gems.find(row => row.id === id && row.kind === 'support');
    return support && hasIncompleteSupport(support, groupMetadata) ? [support] : [];
  }) : [];
  const illegal = evaluation ? Object.entries(evaluation.legality).filter(([,value]) => value === 'illegal') : [];
  const unknown = evaluation ? Object.entries(evaluation.legality).filter(([,value]) => value === 'unknown') : [];
  const requirements = evaluation?.result.requirements.filter(row => row.status !== 'met') ?? [];
  const diagnostics = evaluation?.result.diagnostics ?? [];
  const unresolvedReservation = evaluation?.result.reservation.groups.filter(row => row.cost === null || row.reason) ?? [];
  const missingGroup = !current || current.enabled === false;
  const passiveRaw = record(draft.tree);
  const budgetAction = evaluation?.legality.passives === 'unknown' && passiveRaw?.pointBudgetProvenance !== 'verified';
  const skillContextAction = !!current && (evaluation?.legality.skill !== 'verified' || !context?.definition);
  const actionable = Number(missingGroup) + Number(!!budgetAction) + Number(skillContextAction) + incompleteSupports.length + Number(requirements.length > 0) + Number(evaluation?.legality.reservation !== 'verified') + Number(evaluation?.legality.passives === 'illegal') + Number(evaluation?.legality.equipment !== 'verified' && !requirements.length);

  function openSkillContext(event: React.MouseEvent<HTMLButtonElement>) {
    const scope = event.currentTarget.closest('[role=dialog]') ?? document;
    const target = scope.querySelector<HTMLDetailsElement>('.theory-skill-context');
    if (!target) return;
    target.open = true;
    target.scrollIntoView({ block: 'nearest' });
    target.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
  }

  return <details className="readiness-panel" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><ListChecks size={16}/><strong>Resolve blockers</strong>{evaluation && <span>{illegal.length} failed · {unknown.length} unverified domains</span>}</summary>
    <div className="readiness-body">
      {!evaluation ? <p role="status">{evaluated?.error ?? error ?? (!validEncounter ? 'Enter valid encounter settings in Calculations.' : 'Loading pinned calculation evidence…')}</p> : <>
        <div className="readiness-domains">{Object.entries(evaluation.legality).map(([domain,status]) => <span key={domain} data-state={status}>{domain} · {status}</span>)}</div>
        <h3>Inputs and actions {actionable ? `· ${actionable}` : ''}</h3>
        {!actionable && <p>No additional input actions identified for the current evaluation.</p>}
        {missingGroup && <GroupSelection draft={draft} groups={groups} set={set} onStage={onStage}/>}
        {budgetAction && <BudgetInput key={String(passiveRaw?.pointBudgetProvenance ?? 'missing')} draft={draft} tree={data?.tree} onStage={onStage}/>}
        {evaluation.legality.passives === 'illegal' && <div className="readiness-action"><h4>Passive allocation</h4><p>The current tree fails canonical legality checks. Review connected routes, class ownership and allocated points in Passives before staging more nodes.</p></div>}
        {skillContextAction && <div className="readiness-action"><h4>Active skill context</h4><p>Review the saved source definition, part, level, quality and applicable scenario fields. Supply actual observed values where the source requires them.</p>
          <Button variant="outline" onClick={openSkillContext}>Open skill context</Button></div>}
        {current && incompleteSupports.map(support => <SupportSettings key={`${String(current.groupId)}:${support.id}`} support={support} group={current} draft={draft} onStage={onStage}/>)}
        {!!requirements.length && <div className="readiness-action"><h4>Requirements · {requirements.length} unresolved</h4><ul>{requirements.slice(0,12).map((row,index) => <li key={`${row.sourceId}:${index}`}><strong>{nameOf(row.itemId, gems) ?? row.slot} · {row.status}</strong>{Object.keys(row.deficits).length > 0 && <span> · Missing {Object.entries(row.deficits).map(([key,value]) => `${value} ${key}`).join(', ')}</span>}<small>{row.reasons.join(' ')}</small></li>)}</ul>
          {requirements.length > 12 && <p>{requirements.length - 12} additional requirement records are in the calculation inspector.</p>}<p>Stage equipment or connected passives that meet the actual requirements, or select the gem level you intend to use.</p></div>}
        {evaluation.legality.equipment !== 'verified' && !requirements.length && <div className="readiness-action"><h4>Equipment context</h4><p>Review the active weapon set, equipped base types, slot restrictions and imported equipment data in Equipment trials or Character.</p></div>}
        {evaluation.legality.reservation !== 'verified' && <div className="readiness-action"><h4>Spirit reservation</h4><p>{evaluation.result.reservation.overReserved === true ? 'Known reservation exceeds available capacity. Review enabled persistent groups and their actual support settings.' : 'Reservation capacity or one or more source costs are unresolved.'}</p>
          {unresolvedReservation.length > 0 && <ul>{unresolvedReservation.map(row => <li key={row.sourceId}>{row.name ?? nameOf(row.skillId,gems) ?? row.skillId} · {row.reason ?? 'Source cost unavailable'}</li>)}</ul>}<p>Review actual Spirit sources and persistent group context in the saved build. Unsupported source costs remain unresolved.</p></div>}
        <details className="readiness-diagnostics"><summary><CircleAlert size={14}/> Engine evidence and unsupported effects · {diagnostics.length}</summary>
          {diagnostics.length ? <ul>{diagnostics.map((row,index) => <li key={`${row.sourceId}:${index}`}><strong>{row.sourceId}</strong><span>{row.effect}</span>{row.domains?.length && <small>{row.domains.join(', ')}</small>}</li>)}</ul> : <p>No engine diagnostics in this evaluation.</p>}</details>
      </>}
    </div>
  </details>;
}
