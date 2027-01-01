import { grantNames, grantPool, grantedLevels } from '../../../../crafting-engine/poe2/granted-skills.ts';
import { beltSlotsKnown, itemImplicits } from '../../../../crafting-engine/poe2/belt.ts';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChevronDown, Expand, LockKeyhole, Pin } from '@/components/ui/icons';
import {
  affixLimit, affixCount, definition, type Engine, type Item, type ModRecord, type RolledModifier,
} from '../../../../crafting-engine/poe2/engine.ts';
import { corruptionDefinition } from '../../../../crafting-engine/poe2/corruption.ts';
import { canonicalBondedEffects } from '../../../../crafting-engine/poe2/augments.ts';
import { modifierLevelLabel, tierLabel } from '../../../../crafting-engine/poe2/pool-inspection.ts';
import { chancePoolForBase } from '../../../../crafting-engine/poe2/special.ts';
import { reforge } from '../../../../crafting-engine/poe2/workshop.ts';
import { ItemCard } from './ItemCard';
import { finishSiphon } from '../../../../crafting-engine/poe2/siphoner.ts';
import { sanctifiedValues } from '../../../../crafting-engine/poe2/incursion.ts';
import { formatSanctifiedModifierText } from '../../../../crafting-engine/poe2/roll-text.ts';
import { useItems } from './ItemWorkspace';
import { buildItemInstance, displayModText, implicitLines, qualityStats } from './item-editor/item-bridge';
import { itemProperties, itemRequirements } from './item-card-model';
import { readableMechanicText } from './mechanics-model';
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

function sameRoll(a: RolledModifier, b: RolledModifier) {
  return a.instanceId && b.instanceId ? a.instanceId === b.instanceId : a.id === b.id;
}

function rollText(text: string, previous?: string) {
  const numbers = /([+−-]?\d+(?:\.\d+)?%?)/g;
  const parts = readableMechanicText(text).split(numbers);
  const prior = previous && previous !== text ? readableMechanicText(previous).split(numbers) : undefined;
  // Only pair values when the wording and units still describe the same effect.
  const paired = prior && prior.length === parts.length && parts.every((part, i) =>
    i % 2 ? part.endsWith('%') === prior[i]!.endsWith('%') : part === prior[i]);
  return <>
    {prior && !paired && <span className="ws-prior-effect">Was {previous}</span>}
    {parts.map((part, i) => i % 2 ? <strong key={i}>
      {prior && paired && prior[i] !== part && <span className="ws-prior-value">{prior[i]} → </span>}{part}
    </strong> : part)}
  </>;
}

function rollChange(item: Item, index: number, before?: Item) {
  if (!before) return '';
  const row = item.modifiers[index]!;
  const previous = before.modifiers.find(o => sameRoll(row, o));
  if (!previous) return 'Added';
  const effective = item.siphon?.result?.effective[index]?.values ?? row.values;
  const previousValues = before.siphon?.result?.effective.find(v => v.id === previous.id)?.values ?? previous.values;
  return previous.id !== row.id || previous.literalValue !== row.literalValue ||
    JSON.stringify(previousValues) !== JSON.stringify(effective) ? 'Rerolled' : '';
}

export function RollChanges({ engine, item, before }: { engine: Engine; item: Item; before?: Item }) {
  const removed = before?.modifiers.filter(m => !item.modifiers.some(v => sameRoll(v, m))) ?? [];
  return <div className="ws-rolls">
    {item.modifiers.map((row, index) => {
      const mod = definition(engine, row.id);
      const effective = item.siphon?.result?.effective[index]?.values ?? row.values;
      const change = rollChange(item, index, before);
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
    {removed.map(row => {
      const mod = engine.byId.get(row.id);
      return <p className="ws-removed" key={row.instanceId ?? row.id}>
        Removed · {mod ? displayModText(mod, row.values) : row.id}
      </p>;
    })}
  </div>;
}

export function WorkshopItem({ current, library, socket, selectSocket, act, viewPending, pin, children }: {
  current: SessionState; library: Library; socket: number; selectSocket: (index: number) => void;
  act: (id: string) => boolean; viewPending: () => void; pin: () => void;
  children: ReactNode;
}) {
  const { engine, session } = current;
  const { item, history } = session;
  const [fullCardOpen, setFullCardOpen] = useState(false);
  const { pending, special, forgemark, base } = item;
  const old = history.at(-1)?.before;
  const implicits = implicitLines(item);
  const implicitDefinitions = itemImplicits(item);
  const model = useMemo(() => buildItemInstance(item, engine, 'preview', 0), [item, engine]);
  const prior = useMemo(() => old && old.base.id === item.base.id
    ? buildItemInstance(old, engine, 'preview', 0) : undefined, [old, item.base.id, engine]);
  const removed = prior && old ? old.modifiers.flatMap((row, i) =>
    item.modifiers.some(next => sameRoll(row, next)) ? [] : [prior.explicit[i]!.text]) : [];
  const totals = workshopItemTotals(model);
  const bonuses = [
    ['Elemental res', totals.elemental, '%'], ['Total res', totals.total, '%'],
    ['Life', totals.life, ''], ['Mana', totals.mana, ''], ['Energy shield', totals.energyShield, ''],
    ['Strength', totals.strength, ''], ['Dexterity', totals.dexterity, ''], ['Intelligence', totals.intelligence, ''],
  ] as const;
  const modifiers = item.modifiers.map((row, index) => ({ row, mod: definition(engine, row.id),
    text: model.explicit[index]!.text, values: row.values, change: rollChange(item, index, old) }));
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
  const others = modifiers.filter(({ mod }) => !['prefix', 'suffix'].includes(mod.affixType));
  function renderRoll(key: string, text: string, stats: Parameters<typeof rollPosition>[1],
    values: Readonly<Record<string, number>>, mod?: ModRecord, change = '', origin?: RolledModifier['origin'], previous?: string) {
    const missingText = !text || text === key || text === mod?.id || text.startsWith('Unresolved · ');
    const changedValue = !missingText && previous && previous !== text && !previous.startsWith('Unresolved · ');
    const position = rollPosition(values, stats);
    const range = rangeText(stats);
    const marker = position != null && !missingText && `Raw roll ${values[stats[0]!.id]} within ${range}`;
    const resistance = text?.match(/^[+−-]?\d+% to (Fire|Cold|Lightning|Chaos) Resistance$/)?.[1];
    const tier = mod && tierLabel(engine, mod);
    const level = mod && engine.requiredItemLevelById.get(mod.id);
    return <details className="ws-modifier-row" key={key} data-change={change || (changedValue ? 'Changed' : '')}>
      <summary>
        <span className="ws-modifier-effect" data-resistance={resistance}>
          {missingText ? 'Effect text unavailable' : rollText(text, changedValue ? previous : undefined)}
        </span>
        {origin && origin !== 'natural' && <small className="ws-roll-origin">{origin}</small>}
        {change && !changedValue && <small>{change}</small>}
        {marker && <span className="ws-roll-marker" role="img" aria-label={marker} title={marker}
          style={{ '--roll': `${position}%` } as CSSProperties}/>}
        {tier && tier !== '—' && <b title="T1 is highest. Unpublished tiers are estimated by modifier level.">{tier}</b>}
        <ChevronDown size={14} aria-hidden="true"/>
      </summary>
      <div className="ws-roll-detail">
        {missingText ? <span>Source ID · {mod?.id ?? key}</span> : mod?.name && <strong>{mod.name}</strong>}
        <span className="ws-modifier-range">Range {range}
          {position != null && <i style={{ '--roll': `${position}%` } as CSSProperties}/>}
        </span>
        <span>Required iLvl {level ?? '—'}</span>
      </div>
    </details>;
  }
  function renderModifier({ row, mod, values, text, change }: typeof modifiers[number]) {
    const index = old?.modifiers.findIndex(other => sameRoll(row, other)) ?? -1;
    return renderRoll(row.instanceId ?? row.id, text, mod.stats, values, mod, change, row.origin, prior?.explicit[index]?.text);
  }
  return <section className="ws-panel poe2-craft-item" data-rarity={item.rarity} aria-label="Current item" tabIndex={-1}>
    <div className="ws-item-scroll">
      <div className="ws-item-hero">
        <div className="ws-item-controls">
          <span className="ws-item-rarity">{item.rarity} {base.itemClass}</span>
          <Button variant="ghost" size="sm" onClick={() => setFullCardOpen(true)}><Expand/>Full item card</Button>
          <Button variant="ghost" size="sm" onClick={pin}><Pin/>Pin</Button>
        </div>
        <div className="ws-item-art" aria-hidden="true">
          {base.icon ? <img src={base.icon} alt=""/> : <span>{base.name.slice(0, 2)}</span>}
        </div>
        <div className="ws-item-heading">
          <h2>{itemName}</h2>
          {unique && <div className="ws-item-base">{base.name}</div>}
          <div className="ws-item-meta"><span>Item level <b>{item.itemLevel}</b></span>
            <span>Seed <b>{current.seed}</b></span>
            {base.itemClass === 'Belt' && charmSlots == null && <span>Charm slots unknown</span>}
            {!!item.sockets.length && <span>Augment sockets <b>{item.sockets.filter(Boolean).length}/{item.sockets.length}</b></span>}
            {!!item.quality && <span>{item.qualityType && item.qualityType + ' · '}Quality +{item.quality}%</span>}
          </div>
          {baseProperties.length > 0 && <div className="ws-base-properties" aria-label="Base properties">
            {baseProperties.map(property => <span key={property.label}>{property.label} <b>{property.value}</b></span>)}
          </div>}
          {requirements && <div className="ws-item-requirements">Requires {requirements}</div>}
        </div>
      </div>
      <div className="ws-modifiers">
        {item.siphon?.stage === 'incubating' && <div className="ws-pending">
          <div className="ws-inline"><CraftArt entry={library.get(item.siphon.sourceId)} size={36}/>
            <strong>Bathing in Blood · awaiting kills</strong></div>
          <span>Assume the required kills are complete. The kill count and minimum monster level are unknown.</span>
          <Button onClick={() => act(finishSiphon)}>Complete Vaal Siphoner</Button>
        </div>}
        {forgemark && <div className="ws-pending"><strong>Marked {forgemark.side} · {forgemark.kind}</strong>
          <span>{engine.byId.get(forgemark.modifierId)?.text}</span>
          <Button onClick={() => act(reforge)}>Use Reforging Bench</Button></div>}
        {item.rarity === 'unique' ? <div className="ws-card"><CraftCard engine={engine} item={item}/></div> : !special?.destroyed && <>
          {implicits.length > 0 && <section className="ws-modifier-section ws-implicit">
            <h4 className="ws-modifier-group">Implicit</h4>
            {implicits.map((line, index) => renderRoll(line.id, line.text, implicitDefinitions[index]?.stats ?? line.stats,
              item.implicitRolls?.[index]?.values ?? {}, engine.byId.get(line.id), '', undefined,
              prior?.implicit.find(oldLine => oldLine.id === line.id)?.text))}
          </section>}
          {(['prefix', 'suffix'] as const).map(side => {
            const rows = modifiers.filter(entry => entry.mod.affixType === side);
            const used = affixCount(engine, item, side);
            const total = Math.max(used, affixLimit(item, side));
            if (!total) return null;
            return <section className={`ws-modifier-section ws-${side}`} key={side}>
              <h4 className="ws-modifier-group">
                {side === 'prefix' ? 'Prefixes' : 'Suffixes'} {used}/{total}
                <span className="ws-slots" aria-hidden="true">
                  {Array.from({ length: total }, (_, i) => <i key={i} data-filled={used > i}
                    data-pending={pending?.lockedSide === side && used - 1 === i}/>)}
                </span>
                {used < total && <span>{total - used} open</span>}
              </h4>
              {rows.map(renderModifier)}
              {pending?.lockedSide === side && <div className="ws-pending ws-reserved">
                <CraftArt entry={library.get(pending.sourceId)} size={22}/>
                <span>{pending.options.length ? 'Choose a' : 'Unrevealed'} Desecrated {side}</span>
                <Button variant="ghost" size="sm" onClick={viewPending}>Well of Souls</Button>
              </div>}
            </section>;
          })}
          {item.rarity === 'normal' && !modifiers.length && !implicits.length &&
            <p className="ws-pristine">No modifiers</p>}
          {others.length > 0 && <section className="ws-modifier-section ws-other-mods">
            <h4 className="ws-modifier-group">Other modifiers</h4>
            {others.map(renderModifier)}
          </section>}
          {removed.length > 0 && <section className="ws-modifier-section ws-lost">
            <h4 className="ws-modifier-group">Removed</h4>
            {removed.map((text, i) => <p key={i}>{readableMechanicText(text)}</p>)}
          </section>}
          <CraftEffects engine={engine} item={item}/>
        </>}
        <div className="ws-occupancy" aria-label="Item conditions">
          {item.fracturedId && <span><LockKeyhole size={12}/> Fractured · protected</span>}
          {item.supportSockets && <span>Support sockets {item.supportSockets}/5 · Gem level {item.skillGemLevel ?? 1}</span>}
          {special?.hinekoraLock && <b>Hinekora’s Lock</b>}
          {special?.mirrored && <b>Mirrored</b>}{special?.corrupted && <b>Corrupted</b>}
          {special?.chanceOutcome === 'protected-failure' && <b>Chance failed · base protected</b>}
        </div>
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
                {aug.effects.map(line => <p key={line}>{readableMechanicText(line)}</p>)}
                {bonded.length > 0 && <section><small>Bonded only · conditional</small>
                  {bonded.map(line => <p key={line}>{line}</p>)}</section>}
              </details>;
            })}
          </>}
        {!special?.destroyed && bonuses.some(([, value]) => value !== 0) && (
          <details className="ws-totals">
            <summary>
              <strong>Item totals</strong>
              {bonuses.filter(([, value]) => value !== 0).map(([label, value, unit]) => (
                <span key={label}>{label} <b>{value > 0 ? '+' : ''}{value}{unit}</b></span>
              ))}
              <ChevronDown size={14} aria-hidden="true"/>
            </summary>
            <p>Fire {totals.fire}% · Cold {totals.cold}% · Lightning {totals.lightning}% · Chaos {totals.chaos}%</p>
            <p>Elemental sums fire, cold and lightning. Total includes chaos. Counts direct modifier and socket bonuses only.
              Flat bonuses exclude base defences, percentage increases and conditional effects.</p>
          </details>
        )}
        {(item.modifiers.length > 0 || !!old?.modifiers.length) && (
          <details className="ws-roll-sources">
            <summary>{old ? 'Roll changes and sources' : 'Roll sources and values'}<ChevronDown size={14}/></summary>
            <RollChanges engine={engine} item={item} before={old}/>
          </details>
        )}
      </div>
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
