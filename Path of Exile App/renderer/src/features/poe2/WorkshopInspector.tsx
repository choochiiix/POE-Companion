import { ancientsOmen, ancientsPool, chancePoolForBase } from '../../../../crafting-engine/poe2/special.ts';
import { useState, type ReactNode, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ChevronDown, CloseIcon, LockKeyhole, Plus, Check } from '@/components/ui/icons';
import { adorned, vaalCultivationOrb } from '../../../../crafting-engine/poe2/cultivation.ts';
import { destabiliser, soulCores } from '../../../../crafting-engine/poe2/cores.ts';
import { availableRecipes, runeforgingIds } from '../../../../crafting-engine/poe2/runeforge.ts';
import { WorkshopRuneforge, type StartForge } from './WorkshopRuneforge';
import { currencyEvidence, unavailableReason } from '../../../../crafting-engine/poe2/support.ts';
import { CURRENCIES, siblingEngine, type ApplyResult, type Item, type Catalog } from '../../../../crafting-engine/poe2/engine.ts';
import { essenceEffects } from '../../../../crafting-engine/poe2/essences.ts';
import { forgemarkNames } from '../../../../crafting-engine/poe2/benches.ts';
import {
  instill, reveal, matchesOmen, omenReason, omenTargets, orbName, previewWorkshop, recombine, workshopBranches, type WorkshopSelection,
} from '../../../../crafting-engine/poe2/workshop.ts';
import { Recombination, Instilling } from './WorkshopBenches';
import { CraftCard } from './WorkshopItem';
import CraftingSockets from './CraftingSockets';
import { CraftArt } from './CurrencyPicker';
import type { Library, LibraryEntry, SessionState } from './workshop-model';
import { readableMechanicText } from './mechanics-model';

// In this list the player has already chosen the operation. Retain target restrictions.
function omenSummary(description: string) {
  return readableMechanicText(description).replace(/\s+/g, ' ')
    .replace(/^While this item is active in your inventory your next /, '')
    .replace(/^(?:Orb of \w+|\w+ Orb|Desecration attempt) will /, 'Will ');
}

export default function WorkshopInspector({ current, sessions, library, catalog, startForge, selected, socket, selectSocket, act,
  toggle, insert, compare, notify, wellButton, openWell, children }: {
  catalog: Catalog; startForge: StartForge;
  current: SessionState; sessions: readonly SessionState[]; library: Library; selected: LibraryEntry;
  socket: number; selectSocket: (index: number) => void; act: (id: string, selection?: WorkshopSelection) => boolean;
  toggle: (name: string) => void; insert: (id: string) => void; compare: (id: string) => ReactNode;
  wellButton: Ref<HTMLButtonElement>; openWell: () => void; notify: (status: string) => void; children?: ReactNode;
}) {
  const { session, engine } = current;
  const { item, activeOmens } = session;
  const [marked, mark] = useState('');
  const [forecast, setForecast] = useState<{
    before: Item; result: Extract<ApplyResult, { ok: true }>; omens: readonly string[]; choice?: string;
  }>();
  const { name, id, category, augment } = selected;
  const omen = category === 'Omens';
  const chance = ['Orb of Chance', 'Omen of Chance', ancientsOmen].includes(name);
  const classPool = name === ancientsOmen || (name === 'Orb of Chance' && activeOmens.includes(ancientsOmen));
  const outcomes = !chance ? [] : classPool
    ? (ancientsPool(item.base)?.outcomes ?? []).map(id => catalog.uniques?.find(u => u.id === id)?.name)
    : chancePoolForBase(item.base).map(u => u.name);
  const isMarked = forgemarkNames.includes(name);
  const inputs = availableRecipes(item, id);
  const forging = runeforgingIds.has(id);
  const plan = inputs.length === 1 ? inputs[0] : inputs.find(r => r.id === marked);
  const selection = isMarked || id === destabiliser ? marked : plan?.id;
  const preview = previewWorkshop(engine, item, id, activeOmens, selection);
  const armed = activeOmens.includes(name);
  const evidence = currencyEvidence(id);
  const unsupported = unavailableReason(id);
  const reason = unsupported ?? (omen ? armed ? null : omenReason(name, activeOmens, item) : preview.reason);
  const applicable = [...omenTargets.keys()].filter(o => matchesOmen(id, o));
  const effects = category === 'Essences' ? essenceEffects(engine, item, name, activeOmens) : [];
  const rule = CURRENCIES.find(c => c.name === name);
  const hidden = item.pending && !item.pending.options.length;
  const activeForecast = forecast?.before === item && forecast.omens === activeOmens && forecast.choice === selection;
  const { pending } = item;
  const echo = 'Omen of Abyssal Echoes';
  const echoArmed = activeOmens.includes(echo);
  const waiting = pending ? activeOmens.filter(o => o !== echo) : activeOmens;
  const isSource = pending?.sourceId === id;
  // Only name a side when every legal branch reserves it without a removal.
  const branches = category === 'Abyssal materials' && !reason && !preview.risk
    ? workshopBranches(engine, item, id, activeOmens) : [];
  const side = branches[0]?.side;
  const reserved = side && branches.every(branch => !branch.removed && branch.side === side) ? side : null;
  return <section className="ws-panel ws-inspector" aria-label="Action inspector">
    {pending && <div className="ws-well-step">
      <div className="ws-inspect-action">
        <CraftArt entry={library.get(pending.sourceId)} size={72}/>
        <div><small>{pending.options.length ? 'Choose a modifier' : 'Slot reserved'}</small>
          <h2>Well of Souls</h2></div>
      </div>
      <p>{pending.options.length
        ? 'Your choices are saved. Confirm one to finish the Desecrated ' + pending.lockedSide + '.'
        : 'Reveal the choices for your Desecrated ' + pending.lockedSide + '. Values stay hidden until you confirm.'}</p>
      {pending.guaranteedFaction && <span>{pending.guaranteedFaction} guaranteed</span>}
      {pending.remainingSides && <small>{pending.remainingSides.length + 1} decisions left</small>}
      {!pending.options.length && <button type="button" className="ws-echo" onClick={() => toggle(echo)}
        aria-label={(echoArmed ? 'Disarm ' : 'Arm ') + echo} aria-pressed={echoArmed}>
        <CraftArt entry={library.get(echo)} size={34}/>
        <span>{echo}<small>Allows one reroll of all choices</small></span>
        {echoArmed ? <Check size={16}/> : <Plus size={16}/>}
      </button>}
      <Button ref={wellButton} className="ws-open-well" onClick={() => { if (pending.options.length || act(reveal)) openWell(); }}>
        {pending.options.length ? 'Reopen Well of Souls' : 'Reveal at Well of Souls'}
      </Button>
    </div>}
    {!isSource && <>
      <div className="ws-inspect-action">
        <CraftArt entry={selected} size={62}/>
        <div>
          <small>{category}</small>
          <h2>{name}</h2>
        </div>
      </div>
      {!augment && <p className="ws-description">{readableMechanicText(rule?.operation || selected.description)}</p>}
      {category === 'Abyssal materials' && !reason && <p className="ws-next-step">
        {reserved && <>Reserves one open <strong>{reserved}</strong>. </>}
        Choose one of three modifiers at the Well of Souls.
      </p>}
      {name.includes("Jeweller's Orb") && <small>Applies to a standalone Skill Gem or every recorded skill on one item. Augment sockets stay unchanged.</small>}
      {name === 'Perfect Flux' && <small>Sets every recorded skill on this item to level 20. Support sockets stay unchanged.</small>}
      {outcomes.length > 0 && <details className="ws-effect">
        <summary>Possible Uniques · {outcomes.length}</summary>
        {outcomes.map(outcome => <p key={outcome}>{outcome}</p>)}
        <small>Equal outcome weights assumed. {classPool ? 'Selects a Unique from this class.' : 'Failure is possible.'}</small>
      </details>}
      {selected.artReason && <small>Artwork withheld · distribution permission unconfirmed</small>}
      {forging && <WorkshopRuneforge catalog={catalog} material={id} library={library} item={item}
        options={inputs} select={mark} current={plan} start={startForge}/>}
      {augment ? <CraftingSockets entry={selected} engine={engine} item={item} library={library} index={socket}
        select={selectSocket} insert={insert} add={() => act('artificer')} preview={compare}/> :
        id === recombine ? <Recombination current={current} sessions={sessions} onChange={notify}/> :
        id === instill ? <Instilling current={current} library={library} apply={act}/> : <>
        {omen && <small>Triggers on {orbName(omenTargets.get(name) ?? '')}.</small>}
        {effects.length > 0 && <div className="ws-effect">
          <strong>Guaranteed on {item.base.itemClass}</strong>
          {[...new Set(effects)].map(text => <p key={text}>{readableMechanicText(text)}</p>)}
        </div>}
        {id === vaalCultivationOrb && <div className="ws-forge">
          <Button size="sm" variant="outline" onClick={() => startForge(adorned.baseId, adorned.uniqueId)}>
            Try a corrupted copy of The Adorned
          </Button>
          <details><summary>{adorned.pool.length} possible replacements</summary>
            {adorned.pool.map(row => <p key={row.id}>{row.text}</p>)}
          </details>
          <small>The sample opens in a new session. Only this Jewel’s original modifier is mapped.</small>
        </div>}
        {id === destabiliser && <div className="ws-forge"><label>Unsocketed core
          <SpringSelect aria-label="Unsocketed Soul Core" value={marked} onChange={e => mark(e.target.value)}>
            <option value="">Choose a Soul Core</option>
            {soulCores.map(core => <option key={core.id} value={core.id}>
              {(core.coreTier ? 'Tier ' + core.coreTier : 'Ancient') + ' · ' + core.name}
            </option>)}
          </SpringSelect></label>
          {marked && <span><CraftArt entry={library.get(marked)} size={32}/>{library.get(marked)?.name}</span>}
          <small>Uses a separate simulated input. Review all outputs in History.</small>
        </div>}
        {isMarked && <label>Explicit modifier
          <SpringSelect value={marked} aria-label="Modifier to mark" onChange={e => mark(e.target.value)}>
            <option value="">Choose a modifier</option>
            {item.modifiers.map(m => <option key={m.id} value={m.id}>{engine.byId.get(m.id)?.text ?? m.id}</option>)}
          </SpringSelect></label>}
        {!omen && !reason && <section className="ws-action-outlook" aria-label="Before applying">
          <div className="ws-outlook-line"><span>Cost</span><div>
            {preview.costs.length ? [...new Set(preview.costs)].map((cost, index) => {
              const material = library.get(cost);
              const amount = preview.amounts?.[cost] ?? preview.costs.filter(value => value === cost).length;
              return <span className="ws-cost-material" key={cost + index}>
                <CraftArt entry={material} size={23}/>{material?.name ?? orbName(cost)}<b>×{amount}</b>
              </span>;
            }) : <span>No additional material</span>}
          </div></div>
          {preview.risk && <p className="ws-outlook-risk"><b>Risk</b>{preview.risk}</p>}
          {preview.assumption && (preview.assumption.includes('Actual Well odds are unknown')
            ? <details className="ws-sampling">
              <summary>Simulated outcome. Actual Well odds are unknown.</summary>
              <p>{preview.assumption}</p>
            </details>
            : <p className="ws-outlook-assumption"><b>Simulation</b>{preview.assumption}</p>)}
        </section>}
        <div className="ws-action-commit">
          {reason && <div className="ws-decision" id="ws-current-reason">
            <b><LockKeyhole size={14}/>{unsupported ? evidence?.status === 'historical' ? 'Historical' : 'Evidence missing' : 'Unavailable'}</b>
            <p>{reason}</p>
          </div>}
          <Button className="ws-apply" aria-label={omen ? undefined : 'Apply ' + name}
            aria-describedby={reason ? 'ws-current-reason' : undefined} aria-disabled={!!reason} disabled={!!reason}
            onClick={() => { if (!reason) { if (omen) toggle(name); else if (act(id, selection)) mark(''); } }}>
            {omen ? armed ? 'Disarm' : 'Arm Omen' : 'Apply'}
          </Button>
        </div>
        {item.special?.hinekoraLock && id !== destabiliser && !omen && !reason && !hidden &&
          <Button variant="outline" onClick={() => {
            const result = session.forecast(id, selection);
            if (result.ok) setForecast({ before: item, result, omens: activeOmens, choice: selection });
            else notify(result.reason);
          }}>Inspect with Hinekora’s Lock</Button>}
        {activeForecast && <div><strong>Forecast · nothing spent</strong>
          {forecast.result.item.special?.destroyed ? <p>Item destroyed</p> :
            <CraftCard engine={siblingEngine(engine, forecast.result.item.base.id) ?? engine}
              item={forecast.result.item}/>}
          {forecast.result.secondary?.map((s, i) => <div key={i}>
            <h4>{s.special?.mirrored ? 'Mirrored output' : 'Created item'}</h4>
            <CraftCard engine={siblingEngine(engine, s.base.id) ?? engine} item={s}/>
          </div>)}
          {forecast.result.secondaryAugments?.map((a, i) => <p key={i}>
            <CraftArt entry={library.get(a.id)} size={28}/>Returned · {a.name}
          </p>)}
        </div>}
      </>}
      {applicable.length > 0 && !pending && !item.forgemark && <details className="ws-omens">
        <summary>
          <span>Optional Omens <small>{applicable.length}</small></span>
          <span className="ws-omen-art" aria-hidden="true">
            {applicable.slice(0, 4).map(o => <CraftArt entry={library.get(o)} size={28} key={o}/>)}
          </span>
          <ChevronDown size={15}/>
        </summary>
        {applicable.map(o => {
          const description = library.get(o)?.description ?? '';
          const enabled = activeOmens.includes(o);
          const blocker = enabled ? null : omenReason(o, activeOmens, item);
          return <div key={o}><button type="button" aria-label={(enabled ? 'Disarm ' : 'Arm ') + o} aria-pressed={enabled} aria-disabled={!!blocker}
            title={blocker ?? description} aria-description={blocker ?? description} onClick={() => !blocker && toggle(o)}>
            <CraftArt entry={library.get(o)} size={32}/>
            <span>{o}<small>{blocker ?? omenSummary(description)}</small></span>
            {enabled ? <Check size={16}/> : blocker ? <LockKeyhole size={14}/> : <Plus size={16}/>}</button>
          </div>;
        })}
      </details>}
    </>}
    {waiting.length > 0 && <div className="ws-armed"><h4>Armed · {waiting.length}</h4>
      {waiting.map(o => <button type="button" key={o} aria-label={'Disarm ' + o} onClick={() => toggle(o)}>
        <CraftArt entry={library.get(o)} size={23}/><span>{o} · {matchesOmen(id, o) ? 'applies next' : 'waiting'}</span>
        <CloseIcon size={14}/></button>)}
    </div>}
    <details className="ws-evidence"><summary>Source and rule<ChevronDown size={14}/></summary>
      <small>{id}</small><p>{selected.description}</p>
      {reason && preview.risk && <p>{preview.risk}</p>}
      {reason && preview.assumption && <p>{preview.assumption}</p>}
      <small>{preview.rules} · RePoE source {catalog.patch}</small>
      {evidence && <small>Evidence · {evidence.status} · docs/{evidence.guide}</small>}
      {evidence?.limitation && !unsupported && <p>{evidence.limitation}</p>}
    </details>
    {children}
  </section>;
}
