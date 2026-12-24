import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Artwork } from '../Artwork';
import { EquipmentSummary } from '../EquipmentCard';
import { useLab } from '../intelligence/lab';
import { useCalculationData } from '../Comparison';
import { evaluateBuild } from '../evaluation';
import { EQUIPMENT_SLOTS, equipmentPatch, getEquippedItem, isRecord, type Poe2CharacterClass, type Poe2EquipmentSlot } from '../character-model';
import { mergePoe2Build, validateBuild, validateEquipmentItem, type Build } from '../platform';
import { makeItemInstance } from '../items-model';
import type { ItemRecord } from '../items-types';
import { itemContext } from '../theory-lab/item-context';
import { starts } from '../studio/model';
import { boardGems, grantOptions, materializeSkills } from './materialize-model';
import type { Diagram, Sources } from './types';
import './materialize.css';

type Props = { diagram: Diagram; data: Sources };
function Studio({ diagram, data, onCreated }: Props & { onCreated: () => void }) {
  const lab = useLab();
  const [baseline] = useState(() => lab.build);
  const [baselineId] = useState(() => lab.id);
  const [foundation, chooseFoundation] = useState('current');
  const [level, changeLevel] = useState('1');
  const [skillId, chooseSkill] = useState('');
  const [grant, chooseGrant] = useState('');
  const [supports, selectSupports] = useState<string[]>([]);
  const [itemId, chooseItem] = useState('');
  const [variant, chooseVariant] = useState('');
  const [slot, chooseSlot] = useState<Poe2EquipmentSlot>();
  const [name, rename] = useState('');
  const [notice, report] = useState('');
  const { data: calculationData, error: loadError } = useCalculationData();
  const classes = useMemo(() => isRecord(calculationData?.characters) && Array.isArray(calculationData.characters.classes) ?
    calculationData.characters.classes.filter(row => isRecord(row) && typeof row.name === 'string') as Poe2CharacterClass[] : [], [calculationData]);
  const skills = useMemo(() => boardGems(diagram, data, 'skill'), [diagram, data]);
  const boardSupports = useMemo(() => boardGems(diagram, data, 'support'), [diagram, data]);
  const skill = skills.find(row => row.id === skillId);
  const className = foundation === 'current' ? String(baseline.className ?? 'Warrior') : foundation;
  const stale = foundation === 'current' && (baselineId !== lab.id || JSON.stringify(baseline) !== JSON.stringify(lab.build));
  const base = useMemo(() => {
    try {
      if (foundation === 'current') return { build: validateBuild(baseline) };
      if (!classes.some(row => row.name === foundation) || !/^\d+$/.test(level) || Number(level) < 1 || Number(level) > 100)
        throw Error('Choose a class and character level from 1 to 100.');
      return { build: validateBuild({ className: foundation, ascendancy: '', level: Number(level), weaponSet: 1 }) };
    } catch (error) { return { error: String(error) }; }
  }, [foundation, baseline, level, classes]);
  const proposal = useMemo(() => {
    if (!base.build || !skill) return {};
    try { return { value: materializeSkills(base.build, skill, supports, data, grant) }; }
    catch (error) { return { error: String(error) }; }
  }, [base.build, skill, supports, data, grant]);
  const group = proposal.value?.group;
  const set = proposal.value?.set ?? 1;
  const existing = proposal.value?.existing;
  const boardItems = useMemo(() => {
    const bases = data.catalog?.bases ?? [];
    const uniques = data.catalog?.uniques ?? [];
    const resolved = diagram.nodes.flatMap(node => {
      const rows = node.kind === 'base' ? bases : node.kind === 'unique' ? uniques : [];
      const item = rows.find(row => row.id === node.sourceId);
      return item ? [item] : [];
    });
    const items = [...new Map(resolved.map(item => [item.id, item])).values()].map(item => ({ item, starter: false }));
    const starter = data.catalog?.bases?.find(item => item.name === starts[className]?.weapon);
    if (starter && !items.some(row => row.item.id === starter.id)) items.push({ item: starter, starter: true });
    return items;
  }, [data.catalog, diagram, className]);
  const item = boardItems.find(row => row.item.id === itemId)?.item;
  const itemVariants = item && Array.isArray(item.variants) ? item.variants.filter(isRecord).filter(row =>
    typeof row.id === 'string' && typeof row.label === 'string') : [];
  const trial = useMemo(() => {
    if (!item || !proposal.value || !calculationData) return {};
    const build = proposal.value.build;
    try {
      const catalog = isRecord(calculationData.items) ? calculationData.items : undefined;
      const sources = Array.isArray(catalog?.bases) ? catalog.bases.filter(isRecord) : [];
      const source = sources.find(row => row.id === item.id && row.rarity !== 'Unique');
      if (item.rarity === 'Unique') {
        const context = itemContext(build, item, calculationData, variant || undefined);
        return { slots: context.slots, notes: context.notes };
      }
      if (!source || !Array.isArray(source.allowedSlots) || source.detailStatus)
        throw Error('No verified equipment base record.');
      const record = source as unknown as ItemRecord;
      const instance = { ...makeItemInstance(record), icon: record.icon, allowedSlots: record.allowedSlots };
      validateEquipmentItem(instance);
      const slots = EQUIPMENT_SLOTS.filter(slot => record.allowedSlots.includes(slot.key)).map(slot => ({
        key: slot.key, label: slot.label + (slot.weapon ? ' · Set ' + set : ''),
        replacing: String(getEquippedItem(build, slot.key, set)?.name ?? 'Empty'),
        changes: equipmentPatch(build, slot.key, set, instance),
        warning: undefined as string | undefined,
      }));
      return { slots, notes: [] as string[] };
    } catch (error) { return { error: String(error) }; }
  }, [item, proposal.value, calculationData, variant, set]);
  const destination = trial.slots?.find(row => row.key === slot) ?? trial.slots?.[0];
  const result = useMemo(() => {
    if (!proposal.value || !calculationData) return {};
    try {
      let build = proposal.value.build;
      if (item) {
        if (!destination?.changes) throw Error(destination?.warning || trial.error || 'Choose a verified equipment destination.');
        if (['main-hand', 'off-hand'].includes(destination.key) && isRecord(build.equipment)) {
          const other = destination.key === 'main-hand' ? 'off-hand' : 'main-hand';
          const currentSet = isRecord(build.weaponSets) ? build.weaponSets[String(set)] : undefined;
          if (isRecord(build.equipment[other]) && (!isRecord(currentSet) || !(other in currentSet)))
            throw Error('Resolve legacy hand equipment in Character before swapping this weapon.');
        }
        build = validateBuild(mergePoe2Build(build, destination.changes));
      }
      const evaluation = evaluateBuild(build, calculationData, lab.encounter.penalty, lab.encounter.enemy, undefined, lab.encounter);
      const requirement = item && destination ? evaluation.result.requirements.find(row => row.sourceId ===
        (['main-hand','off-hand'].includes(destination.key) ? 'weapon-set-' + set + ':' + destination.key : 'equipment:' + destination.key)) : undefined;
      const groupId = String(proposal.value.group.groupId ?? '');
      const skillRequirements = evaluation.result.requirements.filter(row => row.sourceId === 'skill-group:' + groupId ||
        row.sourceId.startsWith('support:') && row.sourceId.endsWith(':' + groupId));
      const blockers = [...proposal.value.errors];
      if (evaluation.legality.skill === 'illegal') blockers.push('The selected skill setup is illegal for the proposed character. Review source part, weapons and gem requirements.');
      if (evaluation.legality.equipment === 'illegal') blockers.push('The resulting equipment combination is illegal.');
      if (item && (requirement?.status !== 'met' || evaluation.legality.equipment !== 'verified'))
        blockers.push('The requested item requires verified equipment compatibility and met requirements.');
      for (const row of skillRequirements) if (row.status === 'unmet' || row.status === 'invalid')
        blockers.push(...row.reasons, ...Object.entries(row.deficits).map(([key,value])=>key+' short by '+value));
      return { build, evaluation, requirement, skillRequirements, blockers: [...new Set(blockers)] };
    } catch (error) { return { error: String(error) }; }
  }, [proposal.value, calculationData, item, destination, trial.error, lab.encounter, set]);
  const passives = diagram.nodes.filter(node => node.kind === 'passive').length;
  const unresolvedGems = diagram.nodes.filter(node => node.kind === 'skill' ? !skills.some(skill => skill.id === node.sourceId) :
    node.kind === 'support' && !boardSupports.some(support => support.id === node.sourceId)).length;

  function save() {
    if (!result.build || result.blockers?.length || stale || !skill) return;
    try {
      if (foundation === 'current' && (baselineId !== lab.id || JSON.stringify(baseline) !== JSON.stringify(lab.build)))
        throw Error('The active build changed. Reopen the board trial.');
      if (lab.create(name.trim() || skill.name + ' · Canvas trial', validateBuild(result.build))) onCreated();
      else report('The new variant could not be saved. Review Lab storage status.');
    } catch (error) { report(String(error)); }
  }

  return <section className="materialize-studio" aria-label="Canvas build trial">
    <div className="materialize-controls">
      <label>Starting build<SpringSelect aria-label="Canvas starting build" value={foundation} onChange={e=>{chooseFoundation(e.target.value);selectSupports([]);chooseItem('');chooseSlot(undefined)}}>
        <option value="current">Current · {lab.entries.find(entry=>entry.id===baselineId)?.name ?? 'Active build'}</option>
        {classes.map(row => <option key={row.name} value={row.name}>New {row.name}</option>)}
      </SpringSelect></label>
      {foundation !== 'current' && <label>Character level<Input type="number" min={1} max={100} value={level} onChange={e=>changeLevel(e.target.value)}/></label>}
      <label>Active skill from board<SpringSelect aria-label="Canvas active skill" value={skillId} onChange={e=>{chooseSkill(e.target.value);chooseGrant('');selectSupports([])}}>
        <option value="">Choose a skill card</option>{skills.map(skill=><option key={skill.id} value={skill.id}>{skill.name}</option>)}
      </SpringSelect></label>
      {skill && !existing && grantOptions(skill).length > 1 && <label>Source grant and part<SpringSelect aria-label="Canvas source skill part" value={grant} onChange={e=>chooseGrant(e.target.value)}>
        <option value="">Choose the exact source part</option>{grantOptions(skill).map(row=><option key={row.key} value={row.key}>{row.name}</option>)}
      </SpringSelect></label>}
    </div>
    {!skills.length && <p role="alert">No selectable active skill cards resolve in the pinned catalog. Add a valid skill card to the board.</p>}
    {unresolvedGems>0&&<p role="status">{unresolvedGems} skill or support cards are unavailable in the pinned selectable sources.</p>}
    {skill && <div className="materialize-skill"><Artwork src={skill.icon} name={skill.name} kind="skill"/><div><strong>{skill.name}</strong><small>Level {group?.level ?? 1} · Weapon set {set}{existing ? ' · Existing group context retained' : ' · New group'}</small></div></div>}
    {skill && <section className="materialize-options">
      <h3>Board support links · {group?.supports?.length ?? 0} linked</h3>
      {boardSupports.length ? boardSupports.map(support=>{
        const linked = existing?.supports?.includes(support.id) ?? false;
        const row = proposal.value?.analysis.find(row=>row.support.id===support.id);
        return <label key={support.id} className="materialize-support">
          <input type="checkbox" checked={linked || supports.includes(support.id)} disabled={linked}
            onChange={e=>selectSupports(old=>e.target.checked?[...old,support.id]:old.filter(id=>id!==support.id))}/>
          <Artwork src={support.icon} name={support.name} kind="support"/>
          <span><strong>{support.name}</strong><small>{linked ? 'Retained existing link' : row?.state ?? 'Awaiting source check'}{row?.disabled ? ' · Disabled in saved context' : ''}</small>
            {row?.reasons.length ? <small>{row.reasons[0]}</small> : null}</span>
        </label>;
      }) : <p>No source-resolved selectable support cards on this board.</p>}
      {existing?.supports?.some(id=>!boardSupports.some(row=>row.id===id)) && <small>Existing off-board links remain in the selected skill group.</small>}
    </section>}
    <section className="materialize-options">
      <h3>Optional equipment</h3>
      <label>One item to try<SpringSelect aria-label="Canvas equipment card" value={itemId} onChange={e=>{chooseItem(e.target.value);chooseVariant('');chooseSlot(undefined)}}>
        <option value="">No equipment change</option>{boardItems.map(row=><option key={row.item.id} value={row.item.id}>{row.item.name}{row.starter?' · Class starter base':''}</option>)}
      </SpringSelect></label>
      {item && <EquipmentSummary item={item}/>}
      {itemVariants.length>1 && <label>Source variant<SpringSelect value={variant} onChange={e=>chooseVariant(e.target.value)}>
        <option value="">Use explicit catalog default</option>{itemVariants.map(row=><option key={String(row.id)} value={String(row.id)}>{String(row.label)}</option>)}
      </SpringSelect></label>}
      {item && trial.slots?.length ? <label>Equipment destination<SpringSelect aria-label="Canvas equipment destination" value={destination?.key??''} onChange={e=>chooseSlot(e.target.value as Poe2EquipmentSlot)}>
        {trial.slots.map(row=><option key={row.key} value={row.key}>{row.label} · {row.replacing}{row.changes?'':' · Blocked'}</option>)}
      </SpringSelect></label> : null}
      {destination?.warning && <p role="alert">{destination.warning}</p>}
      {trial.notes?.map((note,index)=><p key={index}>{note}</p>)}
      {trial.error && <p role="alert">{trial.error}</p>}
    </section>
    {!calculationData&&<p role="status">{loadError||'Loading pinned calculation sources…'}</p>}
    {base.error&&<p role="alert">{base.error}</p>}{proposal.error&&<p role="alert">{proposal.error}</p>}
    {proposal.value?.errors.map((error,index)=><p role="alert" key={index}>{error}</p>)}
    {result.error&&<p role="alert">{result.error}</p>}
    {result.blockers?.map((error,index)=><p role="alert" key={index}>{error}</p>)}
    {result.evaluation && <div className="materialize-evidence">
      <div><small>Skill evidence</small><strong>{result.evaluation.legality.skill}</strong></div>
      <div><small>Equipment evidence</small><strong>{result.evaluation.legality.equipment}</strong></div>
      <div><small>Gem requirements</small><strong>{result.skillRequirements?.filter(row=>row.status==='met').length??0} met / {result.skillRequirements?.length??0}</strong></div>
    </div>}
    {result.evaluation?.legality.skill==='unknown' && <p role="status">The source-linked build remains provisional for skill mechanics. Review calculations in Character.</p>}
    {result.requirement && <p role={result.requirement.status==='met'?'status':'alert'}>Item requirement · {result.requirement.status}{result.requirement.reasons.length?' · '+result.requirement.reasons.join(' · '):''}</p>}
    {stale&&<p role="alert">Active build changed. Reopen the trial to capture its latest context.</p>}
    <p>{passives} passive cards remain on the board for manual tree planning. Other concept cards and unselected skills, supports and equipment remain available on the board.</p>
    <div className="materialize-save">
      <label>New build name<Input maxLength={120} value={name} placeholder={skill?skill.name+' · Canvas trial':'Canvas trial'} onChange={e=>rename(e.target.value)}/></label>
      <Button disabled={!result.build||Boolean(result.blockers?.length)||stale} onClick={save}>Create new build variant</Button>
    </div>
    {notice&&<p role="alert">{notice}</p>}
  </section>;
}

export function Materialize(props: Props) {
  const [open,set]=useState(false);
  return <>
    <Button variant="outline" onClick={()=>set(true)}>Try as build</Button>
    <Dialog open={open} onOpenChange={set}>
      <DialogContent className="experiment-dialog materialize-dialog">
        <DialogTitle>Try canvas as a build</DialogTitle>
        <DialogDescription>Choose a starting character, one active skill, and explicit support links from board cards. Create a separate build variant after source and equipment checks.</DialogDescription>
        {open&&<Studio {...props} onCreated={()=>set(false)}/>}
      </DialogContent>
    </Dialog>
  </>;
}
