import { grantNames, grantPool, grantedLevels } from '../../../../crafting-engine/poe2/granted-skills.ts';
import { itemImplicits } from '../../../../crafting-engine/poe2/belt.ts';
import { useMemo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { LockKeyhole, Pin } from '@/components/ui/icons';
import {
  affixCapacity, affixLimit, affixCount, definition, type Engine, type Item, type RolledModifier,
} from '../../../../crafting-engine/poe2/engine.ts';
import { corruptionDefinition } from '../../../../crafting-engine/poe2/corruption.ts';
import { canonicalBondedEffects } from '../../../../crafting-engine/poe2/augments.ts';
import { modifierLevelLabel, tierLabel } from '../../../../crafting-engine/poe2/pool-inspection.ts';
import { chancePoolForBase } from '../../../../crafting-engine/poe2/special.ts';
import { reveal, reforge } from '../../../../crafting-engine/poe2/workshop.ts';
import { ItemCard } from './ItemCard';
import { finishSiphon } from '../../../../crafting-engine/poe2/siphoner.ts';
import { sanctifiedValues } from '../../../../crafting-engine/poe2/incursion.ts';
import { formatSanctifiedModifierText } from '../../../../crafting-engine/poe2/roll-text.ts';
import { useItems } from './ItemWorkspace';
import { buildItemInstance, displayModText } from './item-editor/item-bridge';
import { CraftArt } from './CurrencyPicker';
import { rarityLabel, type Library, type SessionState } from './workshop-model';

export function CraftCard({ engine, item }: { engine: Engine; item: Item }) {
  const data = useItems()?.data;
  const snapshot = useMemo(() => {
    const model = buildItemInstance(item, engine, 'preview', 0);
    const template = engine.uniques?.find(u => u.id === item.special?.uniqueId);
    const unique = template
      ?? chancePoolForBase(item.base).find(u => u.id === item.special?.uniqueId);
    return { item: unique ? { ...model, name: unique.name, itemId: unique.id,
      explicit: item.special?.uniqueModifiers?.map((text, i) => ({ id: unique.id + '-' + i, text })) } : model,
      template, status: 'reference' as const, warnings: [] };
  }, [item, engine]);
  return <>
    <ItemCard snapshot={snapshot} data={data} source="Current craft"/>
    {snapshot.template?.variant && <p>Source variant · {snapshot.template.variant}</p>}
    {snapshot.template?.referenceImplicits && <div className="ws-effect">
      <strong>Source implicits · reference only</strong>
      {snapshot.template.referenceImplicits.map((line, i) => <small key={i}>{line}</small>)}
      <small>These source lines are not rolled or applied to the item.</small>
    </div>}
    {item.corruption && <section className="ws-corrupted">
      <strong>{item.corruption.twice ? 'Twice-corrupted' : 'Corrupted'} · {item.corruption.outcome.replaceAll('-', ' ')}</strong>
      {item.corruption.enchantments.map(row => {
        const def = corruptionDefinition(row.id)!;
        return <details key={row.id}>
          <summary>{displayModText({ ...def, name: null }, row.values)}</summary>
          <p>{def.text}</p><small>{row.id}</small>
          {def.stats.map(s => <small key={s.id}>{s.id} · {row.values[s.id]} ({s.min} to {s.max})</small>)}
        </details>;
      })}
    </section>}
    {item.socketTopology && <p>1 Jewel socket · all Augment sockets consumed</p>}
    {item.grantedSkills && <div className="ws-effect">
      <strong>Granted skills · level {item.perfectFlux?.level ?? item.grantedSkills.level}</strong>
      {item.grantedSkills.ids.map(id => <small key={id}>{grantNames[id]}</small>)}
      <small>{item.grantedSkills.sockets}/5 support sockets{item.grantedSkills.jewellerId && ' · upgraded'}</small>
      {item.perfectFlux && <small>Perfect Flux · upgraded from level {item.grantedSkills.level}</small>}
      {item.rarity !== 'unique' && grantPool(item).length > 1 &&
        <small>One of {grantPool(item).length} possible buffs · equal odds assumed</small>}
      {grantedLevels(item.itemLevel).length > 1 &&
        <small>Eligible levels {grantedLevels(item.itemLevel).join(', ')} · equal odds assumed</small>}
    </div>}
    {item.cultivation && <div className="ws-effect">
      <strong>Cultivated · one modifier replaced</strong>
      <p>Removed {item.cultivation.removed.value}% increased effect for corrupted Magic Jewels.</p>
      <small>{item.cultivation.added.id} · {item.cultivation.added.value}</small>
    </div>}
    {item.siphon?.result && <div className="ws-effect">
      <strong>Vaal Siphoner · effective rolls</strong>
      {item.siphon.result.effective.map((row, i) => {
        const { before, index } = item.siphon!.result!;
        const previous = before[i]!;
        const line = definition(engine, row.id);
        return <details key={i}>
          <summary>{i === index && (previous.id === row.id ? 'Lowest tier · ' : 'Downgraded · ')}
            {formatSanctifiedModifierText(line, row.values, item.modifiers[i]!.values)}</summary>
          <small>{previous.id} → {row.id}</small>
          {Object.entries(row.values).map(([stat, value]) => <small key={stat}>
            {stat} · {previous.values[stat]} → {value}</small>)}
        </details>;
      })}
    </div>}
    {item.sanctification && <div className="ws-effect"><strong>Sanctified · effective rolls</strong>
      {item.sanctification.rolls.map(row => {
        const values = sanctifiedValues(item, row.scope, row.index)!;
        const line = row.scope === 'implicit' ? itemImplicits(item)[row.index] : engine.byId.get(row.modifierId);
        return <details key={row.scope + row.index}>
          <summary>{row.multiplierPercent}% · {line ? formatSanctifiedModifierText({ ...line, name: null }, values, row.values) : row.modifierId}</summary>
          {Object.entries(values).map(([id, v]) => <small key={id}>{id} · {row.values[id]} → {v}</small>)}
        </details>;
      })}</div>}
    {item.infusion && <p>Infused · quality {item.infusion.qualityBefore}% → {item.quality}%</p>}
  </>;
}

export function RollChanges({ engine, item, before }: { engine: Engine; item: Item; before?: Item }) {
  const same = (a: RolledModifier, b: RolledModifier) =>
    a.instanceId && b.instanceId ? a.instanceId === b.instanceId : a.id === b.id;
  const removed = before?.modifiers.filter(m => !item.modifiers.some(v => same(v, m))) ?? [];
  return <div className="ws-rolls">
    {item.modifiers.map((row, index) => {
      const mod = definition(engine, row.id);
      const previous = before?.modifiers.find(o => same(row, o));
      const effective = item.siphon?.result?.effective[index]?.values ?? row.values;
      const previousValues = before?.siphon?.result?.effective.find(v => v.id === previous?.id)?.values ?? previous?.values;
      const change = !before ? '' : !previous ? 'Added' :
        previous.id !== row.id || previous.literalValue !== row.literalValue || JSON.stringify(previousValues) !== JSON.stringify(effective) ? 'Rerolled' : '';
      return <details key={row.instanceId ?? row.id} data-change={change}>
        <summary>
          <span>{row.id === item.fracturedId && <LockKeyhole size={13} aria-label="Fractured"/>}
            {mod.affixType === 'prefix' ? 'P' : 'S'} · {mod.name || (row.origin === 'emotion' ? 'Liquid Emotion' : mod.id)}</span>
          <span>{change && <b>{change} · </b>}{row.origin !== 'natural' ? row.origin : ''}
            {' ' + tierLabel(engine, mod)} · {modifierLevelLabel(engine, mod)}</span>
        </summary>
        <p>{mod.text}</p>
        {row.literalValue !== undefined && <small>Rolled {row.literalValue} · display only</small>}
        {row.convertedFrom && <small>Converted from {row.convertedFrom.id}</small>}
        {!!mod.sourceRecord.influenceName && <small>Enabled by {String(mod.sourceRecord.influenceName)}</small>}
        {mod.stats.filter(stat => stat.id !== 'dummy_stat_display_nothing').map(stat => <small key={stat.id}>{stat.id} · {row.values[stat.id]} ({stat.min} to {stat.max}){item.siphon?.result && ' · effective ' + effective[stat.id]}</small>)}
        <small>{row.sourceId ? 'Source · ' + row.sourceId : 'Natural pool'} · {row.id} · {row.instanceId}</small>
      </details>;
    })}
    {removed.map(row => <p className="ws-removed" key={row.id}>Removed · {engine.byId.get(row.id)?.text ?? row.id}</p>)}
  </div>;
}

export function WorkshopItem({ current, library, socket, selectSocket, act, openWell, toggleEchoes, pin, children }: {
  current: SessionState; library: Library; socket: number; selectSocket: (index: number) => void;
  act: (id: string) => boolean; openWell: () => void; toggleEchoes: () => void; pin: () => void;
  children: ReactNode;
}) {
  const { engine, session } = current;
  const { item, activeOmens, history } = session;
  const { pending, special, forgemark, base } = item;
  const cap = affixCapacity(base, item.rarity);
  const echo = 'Omen of Abyssal Echoes';
  const old = history.at(-1)?.before;
  return <section className="ws-panel poe2-craft-item" data-rarity={item.rarity} aria-label="Current item" tabIndex={-1}>
    <div className="ws-panel-title">
      <h2>Current item</h2>
      <span>iLvl {item.itemLevel} · Seed {current.seed}</span>
      <Button variant="ghost" size="sm" onClick={pin}><Pin/>Pin</Button>
    </div>
    <div className="ws-occupancy" aria-label="Affix slots">
      {cap > 0 && (['prefix','suffix'] as const).map(side => {
        const used = affixCount(engine, item, side);
        const total = Math.max(used, affixLimit(item, side));
        return <span key={side}>{side === 'prefix' ? 'Prefixes' : 'Suffixes'} {used}/{total}
          {Array.from({ length: total }, (_, i) => <i key={i} data-filled={used > i}
            data-pending={pending?.lockedSide === side && used - 1 === i}/>)}
        </span>;
      })}
      {!!item.quality && <span>{item.qualityType} · Quality +{item.quality}%</span>}
      {item.fracturedId && <span><LockKeyhole size={12}/> Fractured · protected</span>}
      {item.supportSockets && <span>Support sockets {item.supportSockets}/5 · Gem level {item.skillGemLevel ?? 1}</span>}
      {special?.hinekoraLock && <b>Hinekora’s Lock</b>}
      {special?.mirrored && <b>Mirrored</b>}{special?.corrupted && <b>Corrupted</b>}
      {special?.chanceOutcome === 'protected-failure' && <b>Chance failed · base protected</b>}
    </div>
    {pending && <div className="ws-pending">
      <div className="ws-inline"><CraftArt entry={library.get(pending.sourceId)} size={36}/>
        <div><strong>{pending.options.length ? 'Choose a' : 'Unrevealed'} Desecrated {pending.lockedSide}</strong>
          <small>{pending.guaranteedFaction ? pending.guaranteedFaction + ' guaranteed · ' : ''}
            {pending.remainingSides ? pending.remainingSides.length + 1 + ' decisions left' : 'Slot reserved'}</small></div>
      </div>
      {!pending.options.length && <Button variant="outline" size="sm" onClick={toggleEchoes}
        aria-label={(activeOmens.includes(echo) ? 'Disarm ' : 'Arm ') + echo}
        aria-pressed={activeOmens.includes(echo)}><CraftArt entry={library.get(echo)} size={23}/>
        {activeOmens.includes(echo) ? 'Disarm' : 'Arm'} {echo}</Button>}
      <Button className="ws-open-well" onClick={() => { if (pending.options.length || act(reveal)) openWell(); }}>
        {pending.options.length ? 'Reopen Well of Souls' : 'Reveal at Well of Souls'}
      </Button>
    </div>}
    {item.siphon?.stage === 'incubating' && <div className="ws-pending">
      <div className="ws-inline"><CraftArt entry={library.get(item.siphon.sourceId)} size={36}/>
        <strong>Bathing in Blood · awaiting kills</strong></div>
      <span>Assume the required kills are complete. The kill count and minimum monster level are unknown.</span>
      <Button onClick={() => act(finishSiphon)}>Complete Vaal Siphoner</Button>
    </div>}
    {forgemark && <div className="ws-pending"><strong>Marked {forgemark.side} · {forgemark.kind}</strong>
      <span>{engine.byId.get(forgemark.modifierId)?.text}</span>
      <Button onClick={() => act(reforge)}>Use Reforging Bench</Button></div>}
    {special?.destroyed ? <div className="ws-empty"><strong>Item destroyed</strong>
      <p>The input was consumed. Review the result in history or undo this step.</p></div> :
      <>
        <div className="ws-card" data-item-rarity={rarityLabel[item.rarity]}>
          {base.icon && <img className="ws-base-art" src={base.icon} alt={base.name} />}
          <CraftCard engine={engine} item={item}/>
        </div>
        {item.instilledNotable && <p>Instilled · {item.instilledNotable.name}</p>}
        {item.sockets.length > 0 && <div className="ws-sockets">
          {item.sockets.map((aug, i) => <Button key={i} size="sm" variant="outline"
            aria-pressed={socket === i} onClick={() => selectSocket(i)}>
            <CraftArt entry={aug ? library.get(aug.id) : undefined} size={24}/>
            {i + 1} · {aug?.name ?? 'Empty'}
          </Button>)}
        </div>}
        {item.sockets.map((aug, index) => {
          if (!aug) return null;
          const bonded = canonicalBondedEffects(item, aug.id);
          return <details key={index} className="ws-socket-info">
            <summary>Socket {index + 1} effects · {aug.name}</summary>
            {aug.effects.map(line => <p key={line}>{line}</p>)}
            {bonded.length > 0 && <section><small>Bonded only · conditional</small>
              {bonded.map(line => <p key={line}>{line}</p>)}</section>}
          </details>;
        })}
        <RollChanges engine={engine} item={item} before={old}/>
      </>}
    {children}
  </section>;
}
