import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Target, ChevronDown } from '@/components/ui/icons';
import { orbName } from '../../../../../crafting-engine/poe2/workshop.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { handoffReason } from '../../../../../crafting-engine/poe2/manual-item.ts';
import { CraftArt } from '../CurrencyPicker';
import { CraftCard } from '../WorkshopItem';
import { useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { craftedSnapshot } from '../item-editor/item-bridge';
import { downloadText } from '../ForeignTransfer';
import type { SessionState, Library } from '../workshop-model';
import { beginPractice, PRACTICE_ACTIONS, practiceTargets, type Practice, type PracticeGoal } from './practice-model';
import './practice-bench.css';

export function PracticeBench({ current, library }: { current: SessionState; library: Library }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  return <details className="practice-bench" open={open} onToggle={event => { setOpen(event.currentTarget.open); if(event.currentTarget.open) setOpened(true); }}>
    <summary><Target size={20}/><div><strong>Practice bench</strong><small>Replayable manual crafting challenges</small></div><ChevronDown size={16}/></summary>
    {opened && <PracticeStudio current={current} library={library}/>}
  </details>;
}

function PracticeStudio({ current, library }: { current: SessionState; library: Library }) {
  const { session } = current;
  const { data } = useItems();
  const vault = useItemVault();
  const [rarity, setRarity] = useState<PracticeGoal['rarity']>('rare');
  const [target, setTarget] = useState('');
  const [filter, setFilter] = useState('');
  const [seed, setSeed] = useState('7429');
  const [budget, setBudget] = useState<'steps' | 'materials'>('materials');
  const [limit, setLimit] = useState('8');
  const [practice, setPractice] = useState<Practice>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const candidates = useMemo(() => practiceTargets(session.engine, session.item.itemLevel, rarity)
    .sort((a,b) => (a.text ?? a.id).localeCompare(b.text ?? b.id)), [session.engine, session.item.itemLevel, rarity]);
  const selected = candidates.find(row => row.id === target);
  const matching = candidates.filter(row => [row.text,row.name,row.id].join(' ').toLowerCase().includes(filter.trim().toLowerCase()));
  const visible = selected && !matching.includes(selected) ? [selected,...matching] : matching;
  const valid = seed !== '' && Number.isSafeInteger(Number(seed)) && Number(seed) >= 0 && Number(seed) <= 0xffffffff &&
    limit !== '' && Number.isSafeInteger(Number(limit)) && Number(limit) >= 1 && Number(limit) <= 50 && (!target || !!selected);
  const result = practice?.session.item;
  const goal = practice?.config.goal;
  const goalMod = goal?.modId ? practice?.session.engine.byId.get(goal.modId) : undefined;
  const capture = useMemo(() => {
    if (!result || !data) return { reason: 'Item source data unavailable.' };
    const reason = handoffReason(result);
    if (reason) return { reason };
    try {
      const snapshot = craftedSnapshot(data, result);
      return snapshot.status === 'structured' && snapshot.raw ? { snapshot } : { reason: 'Exact item handoff unavailable.' };
    } catch (error) { return { reason: String(error) }; }
  }, [result, data, revision]);
  const currentSource = session.item.base.name + ' · item level ' + session.item.itemLevel;

  function start() {
    if (!valid) return;
    try {
      setPractice(beginPractice(session.engine, { itemLevel: session.item.itemLevel, goal: { rarity, ...(target && { modId: target }) },
        seed: Number(seed), limit: Number(limit), budget }));
      setError(''); setNotice(''); setRevision(value => value + 1);
    } catch (error) { setError(String(error)); }
  }
  function save() {
    if (!capture.snapshot || !practice || !result) return;
    const label = ('Practice · ' + result.base.name + ' · seed ' + practice.config.seed).slice(0,120);
    const saved = vault.createMany([{ snapshot: capture.snapshot, source:'crafted', label }]);
    if (!saved.ok) { setError(saved.error); return; }
    const entry = saved.entries[0];
    if (entry) vault.update(entry.id, entry.updatedAt, {
      notes: ('Hypothetical deterministic practice outcome. Game odds unknown. Seed ' + practice.config.seed +
        ', ' + practice.status() + ', ' + practice.used() + '/' + practice.config.limit + ' ' + practice.config.budget + '. Goal: ' +
        practice.config.goal.rarity + ' ' + (practice.config.goal.modId ?? '')).slice(0,1000),
      tags:['hypothetical','practice'],
    });
    setNotice('Saved labeled hypothetical result to Item Vault.'); setError('');
  }
  return <div className="pb-content">
    {!practice ? <>
      <div className="pb-intro"><small>New clean Normal item</small><strong>{currentSource}</strong>
        <span>Choose an ordinary eligible exact tier or just the target rarity. Build it manually using real Workshop currency actions.</span></div>
      <div className="pb-fields">
        <label>Required rarity<SpringSelect value={rarity} onChange={e => { setRarity(e.target.value as PracticeGoal['rarity']); setTarget(''); }}>
          <option value="magic">Magic</option><option value="rare">Rare</option>
        </SpringSelect></label>
        <label>Search exact affix<Input type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Modifier or ID"/></label>
        <label className="pb-wide">Affix objective<SpringSelect value={target} onChange={e => setTarget(e.target.value)}>
          <option value="">Rarity only</option>{visible.map(row => <option key={row.id} value={row.id}>{row.text ?? row.name ?? row.id} · {tierLabel(session.engine,row)} · {row.id}</option>)}
        </SpringSelect></label>
        <label>Budget unit<SpringSelect value={budget} onChange={e => setBudget(e.target.value as typeof budget)}>
          <option value="materials">Total material count</option><option value="steps">Completed steps</option>
        </SpringSelect></label>
        <label>Limit<Input type="number" min={1} max={50} value={limit} onChange={e => setLimit(e.target.value)}/></label>
        <label>Replay seed<Input type="number" min={0} max={0xffffffff} value={seed} onChange={e => setSeed(e.target.value)}/></label>
        <Button disabled={!valid} onClick={start}>Begin practice</Button>
      </div>
      <small>Practice has a separate deterministic sequence. The chosen tiers are ordinary eligible pool entries; reaching them within the selected budget is uncertain.</small>
    </> : result && <>
      <div className="pb-score" data-status={practice.status()}>
        <div><small>Challenge outcome</small><strong>{practice.status()}</strong></div>
        <div><small>Budget used</small><strong>{practice.used()} / {practice.config.limit}</strong></div>
        <div><small>Seed</small><strong>{practice.config.seed}</strong></div>
      </div>
      <progress max={practice.config.limit} value={practice.used()} aria-label="Practice budget used"/>
      <div className="pb-goal"><small>Required outcome</small><strong>{goal?.rarity === 'rare' ? 'Rare' : 'Magic'}{goalMod && ' · ' + (goalMod.text ?? goalMod.id)}</strong>
        <small>{goalMod && tierLabel(practice.session.engine,goalMod)}{goalMod && ' · ' + goalMod.id}</small></div>
      <div className="pb-workspace">
        <div className="pb-item">{result.special?.destroyed ? <p>Item destroyed.</p> : <CraftCard engine={practice.session.engine} item={result}/>}</div>
        <div className="pb-actions">
          <h4>Choose currency</h4>
          {PRACTICE_ACTIONS.map(action => {
            const row = practice.preview(action);
            return <Button key={action} variant="outline" disabled={!!row.reason} title={row.reason ?? row.risk}
              onClick={() => { const response=practice.apply(action); if(!response.ok) setError(response.reason); else {setError('');setNotice('');setRevision(value=>value+1);} }}>
              <CraftArt entry={library.get(row.id)} size={29}/><span><strong>{orbName(action)}</strong><small>{row.reason ?? row.risk ?? 'Available · ' + row.cost + ' budget'}</small></span>
            </Button>;
          })}
        </div>
      </div>
      <div className="pb-controls">
        <Button size="sm" variant="outline" disabled={!practice.session.step} onClick={() => {practice.undo();setRevision(value=>value+1);setError('');setNotice('');}}>Undo step</Button>
        <Button size="sm" variant="outline" onClick={() => {setPractice(practice.retry());setNotice('');setError('');setRevision(value=>value+1);}}>Retry same seed</Button>
        <Button size="sm" variant="ghost" onClick={() => {setPractice(undefined);setError('');setNotice('');}}>New challenge</Button>
      </div>
      <details className="pb-evidence">
        <summary>Attempt evidence · {practice.session.step} steps</summary>
        <div className="pb-history">{practice.session.history.map((row,index) => <span key={index}><b>{index+1}</b>{row.kind==='currency'?orbName(row.id):row.augment.name}
          <small>{row.after.rarity} · {row.after.modifiers.length} modifiers</small></span>)}
          {!practice.session.step && <small>No completed actions.</small>}</div>
        <div className="pb-controls"><Button size="sm" variant="outline" onClick={() => downloadText('poe2-practice-' + practice.config.seed + '.json',JSON.stringify(practice.evidence(),null,2))}>Export evidence</Button></div>
      </details>
      <div className="pb-controls"><Button variant="outline" disabled={!capture.snapshot || !practice.session.step} onClick={save}>Save hypothetical item to Vault</Button>
        {capture.reason && <small>{capture.reason}</small>}</div>
      <small>Budget counts only this isolated experiment. Undo restores the recorded random state and material spend. Actual game odds are unknown.</small>
    </>}
    {error && <p className="pb-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </div>;
}
