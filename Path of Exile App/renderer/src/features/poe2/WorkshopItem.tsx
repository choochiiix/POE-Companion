import { grantNames, grantPool, grantedLevels } from '../../../../crafting-engine/poe2/granted-skills.ts';
import { beltSlotsKnown, itemImplicits } from '../../../../crafting-engine/poe2/belt.ts';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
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
import { buildItemInstance, displayModText, implicitLines, qualityStats } from './item-editor/item-bridge';
import { itemProperties, itemRequirements } from './item-card-model';
import { workshopItemTotals } from './workshop-totals';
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
    <CraftEffects engine={engine} item={item}/>
  </>;
}

function CraftEffects({engine, item}: {engine: Engine; item: Item}) {
  return <>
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
  const [fullCardOpen, setFullCardOpen] = useState(false);
  const { pending, special, forgemark, base } = item;
  const cap = affixCapacity(base, item.rarity);
  const echo = 'Omen of Abyssal Echoes';
  const old = history.at(-1)?.before;
  const implicits = implicitLines(item);
  const implicitDefinitions = itemImplicits(item);
  const model = useMemo(() => buildItemInstance(item, engine, 'preview', 0), [item, engine]);
  const totals = workshopItemTotals(model);
  const bonuses = [
    ['Elemental res', totals.elemental, '%'], ['Total res', totals.total, '%'],
    ['Life', totals.life, ''], ['Mana', totals.mana, ''], ['Energy shield', totals.energyShield, ''],
    ['Strength', totals.strength, ''], ['Dexterity', totals.dexterity, ''], ['Intelligence', totals.intelligence, ''],
  ] as const;
  const modifiers = item.modifiers.map((row, index) => ({ row, mod: definition(engine, row.id),
    text: model.explicit[index]!.text, values: row.values }));
  const unique = engine.uniques?.find(entry => entry.id === special?.uniqueId);
  const itemName = unique?.name ?? base.name;
  const baseProperties = itemProperties(qualityStats(item));
  const requirements = itemRequirements({ ...base.requirements });
  const charmSlots = beltSlotsKnown(item) ? item.implicitRolls?.[base.implicit.length]?.values.local_charm_slots : undefined;
  const rangeText = (stats: readonly { min: number | null; max: number | null }[]) => {
    if (!stats.length || stats.some(stat => stat.min == null || stat.max == null)) return '—';
    const bounds = stats.map(stat => stat.min === stat.max ? String(stat.min) : `${stat.min}–${stat.max}`);
    return bounds.join(' · ');
  };
  const rollPosition = (values: Readonly<Record<string, number>>, stats: readonly { id: string; min: number | null; max: number | null }[]) => {
    if (stats.length !== 1) return undefined;
    const stat = stats[0]!;
    const value = values[stat.id];
    if (value == null || stat.min == null || stat.max == null || stat.max <= stat.min) return undefined;
    return Math.max(0, Math.min(100, (value - stat.min) / (stat.max - stat.min) * 100));
  };
  return <section className="ws-panel poe2-craft-item" data-rarity={item.rarity} aria-label="Current item" tabIndex={-1}>
    <div className="ws-panel-title">
      <h2>Current item</h2>
      <Button variant="outline" size="sm" onClick={() => setFullCardOpen(true)}>Full item card</Button>
      <Button variant="ghost" size="sm" onClick={pin}><Pin/>Pin</Button>
    </div>
    <div className="ws-item-hero">
      <div className="ws-item-art" aria-hidden="true">
        {base.icon ? <img src={base.icon} alt=""/> : <span>{base.name.slice(0, 2)}</span>}
      </div>
      <div className="ws-item-heading">
        <div className="ws-item-rarity">{item.rarity} <span>·</span> {base.itemClass}</div>
        <h3>{itemName}</h3>
        {unique && <div className="ws-item-base">{base.name}</div>}
        <div className="ws-item-meta"><span>Item level <b>{item.itemLevel}</b></span>
          {base.itemClass === 'Belt' && <span>Charm slots <b>{charmSlots ?? 'Unknown'}</b></span>}
          {!!item.sockets.length && <span>Augment sockets <b>{item.sockets.filter(Boolean).length}/{item.sockets.length}</b></span>}
          {!!item.quality && <span>{item.qualityType && item.qualityType + ' · '}Quality +{item.quality}%</span>}
        </div>
        {baseProperties.length > 0 && <div className="ws-base-properties" aria-label="Base properties">
          {baseProperties.map(property => <span key={property.label}>{property.label} <b>{property.value}</b></span>)}
        </div>}
        {requirements && <div className="ws-item-requirements">Requires {requirements}</div>}
      </div>
      <span className="ws-item-seed">Seed {current.seed}</span>
    </div>
    {!special?.destroyed && bonuses.some(([, value]) => value !== 0) && (
      <details className="ws-totals">
        <summary>
          <strong>Item totals</strong>
          {bonuses.filter(([, value]) => value !== 0).map(([label, value, unit]) => (
            <span key={label}>{label} <b>{value > 0 ? '+' : ''}{value}{unit}</b></span>
          ))}
        </summary>
        <p>Fire {totals.fire}% · Cold {totals.cold}% · Lightning {totals.lightning}% · Chaos {totals.chaos}%</p>
        <p>Elemental sums fire, cold and lightning. Total includes chaos. Counts direct modifier and socket bonuses only.
          Flat bonuses exclude base defences, percentage increases and conditional effects.</p>
      </details>
    )}
    <div className="ws-modifiers">
      {item.rarity === 'unique' ? <div className="ws-card"><CraftCard engine={engine} item={item}/></div> : !special?.destroyed && <>
      <div className="ws-modifier-tabs" aria-label="Item details">
        <strong>Modifiers</strong>
      </div>
      <div className="ws-modifier-head" aria-hidden="true"><span>Modifier</span><span>Range</span><span title="T1 is highest. Missing tiers are estimated by modifier level within the family.">Tier</span><span>ilvl</span></div>
      {implicits.length > 0 && <div className="ws-modifier-group ws-implicit"><strong>Implicit</strong></div>}
      {implicits.map((line, index) => {
        const stats = implicitDefinitions[index]?.stats ?? line.stats;
        const values = item.implicitRolls?.[index]?.values ?? {};
        const mod = engine.byId.get(line.id);
        return <div className="ws-modifier-row" key={line.id}>
          <div className="ws-modifier-effect">{line.text}</div>
          <div className="ws-modifier-range">{rangeText(stats)}
            {rollPosition(values, stats) != null && <i style={{ '--roll': `${rollPosition(values, stats)}%` } as CSSProperties}/>}</div>
          <span>{mod ? tierLabel(engine, mod) : '—'}</span>
          <span>{mod ? engine.requiredItemLevelById.get(mod.id) ?? '—' : '—'}</span>
        </div>;
      })}
      {(['prefix', 'suffix'] as const).map(side => {
        const rows = modifiers.filter(entry => entry.mod.affixType === side);
        const used = affixCount(engine, item, side);
        const total = Math.max(used, affixLimit(item, side));
        return <div className={`ws-modifier-section ws-${side}`} key={side}>
          <div className="ws-modifier-group"><strong>{side === 'prefix' ? 'Prefixes' : 'Suffixes'} {used}/{total}</strong>
            <span className="ws-slot-meter" aria-label={`${used} of ${total} ${side} slots used`}>
              {Array.from({ length: total }, (_, index) => <i key={index} data-filled={index < used}/>)}</span>
          </div>
          {rows.map(({ row, mod, values, text }) => <div className="ws-modifier-row" key={row.instanceId ?? row.id}>
            <div className="ws-modifier-effect"><strong>{text}</strong>
              {mod.name && <small>{mod.name}</small>}
            </div>
            <div className="ws-modifier-range">{rangeText(mod.stats)}
              {rollPosition(values, mod.stats) != null && <i style={{ '--roll': `${rollPosition(values, mod.stats)}%` } as CSSProperties}/>}</div>
            <span>{tierLabel(engine, mod)}</span>
            <span>{engine.requiredItemLevelById.get(mod.id) ?? '—'}</span>
          </div>)}
          {used < total && <div className="ws-free-slots">{total - used} open {side}{total - used === 1 ? '' : 'es'}</div>}
        </div>;
      })}
      {item.modifiers.some(row => !['prefix', 'suffix'].includes(engine.byId.get(row.id)?.affixType ?? '')) &&
        <div className="ws-modifier-section ws-other-mods"><div className="ws-modifier-group"><strong>Other modifiers</strong></div>
          {modifiers.filter(entry => !['prefix', 'suffix'].includes(entry.mod.affixType)).map(({ row, mod, values, text }) =>
            <div className="ws-modifier-row" key={row.instanceId ?? row.id}><div className="ws-modifier-effect"><strong>{text}</strong>
              {mod.name && <small>{mod.name}</small>}</div><div className="ws-modifier-range">{rangeText(mod.stats)}</div>
              <span>{tierLabel(engine, mod)}</span>
              <span>{engine.requiredItemLevelById.get(mod.id) ?? '—'}</span></div>)}</div>}
      <CraftEffects engine={engine} item={item}/>
      </>}
      {old ? <RollChanges engine={engine} item={item} before={old}/> : item.modifiers.length > 0 && (
        <details className="ws-roll-sources">
          <summary>Roll sources and values</summary>
          <RollChanges engine={engine} item={item}/>
        </details>
      )}
    <div className="ws-occupancy" aria-label="Item conditions">
      {pending && cap > 0 && (['prefix','suffix'] as const).map(side => {
        const used = affixCount(engine, item, side);
        const total = Math.max(used, affixLimit(item, side));
        return <span key={side}>{side === 'prefix' ? 'Prefixes' : 'Suffixes'} {used}/{total}
          {Array.from({ length: total }, (_, i) => <i key={i} data-filled={used > i}
            data-pending={pending?.lockedSide === side && used - 1 === i}/>)}
        </span>;
      })}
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
          return <details key={index} className="ws-socket-info" open>
            <summary>Socket {index + 1} effects · {aug.name}</summary>
            {aug.effects.map(line => <p key={line}>{line}</p>)}
            {bonded.length > 0 && <section><small>Bonded only · conditional</small>
              {bonded.map(line => <p key={line}>{line}</p>)}</section>}
          </details>;
        })}
      </>}
    </div>
    <div className="ws-item-footer">{children}</div>
    <Dialog open={fullCardOpen} onOpenChange={setFullCardOpen}>
      <DialogContent className="ws-dialog ws-full-item-dialog">
        <DialogTitle>Full item card</DialogTitle>
        <DialogDescription>{itemName} · item level {item.itemLevel} · {item.rarity}</DialogDescription>
        <div className="ws-card" data-item-rarity={rarityLabel[item.rarity]}><CraftCard engine={engine} item={item}/></div>
      </DialogContent>
    </Dialog>
  </section>;
}
