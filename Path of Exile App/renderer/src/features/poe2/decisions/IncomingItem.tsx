import { useMemo } from 'react';
import { Artwork } from '../Artwork';
import { isRecord } from '../character-model';
import { useItems } from '../ItemWorkspace';
import { ItemFinial } from '../ItemCard';
import { displayModifier, itemProperties, itemRequirements } from '../item-card-model';
import { incomingAffixes, type IncomingAffix } from './incoming-affixes';
import type { DisplayRequirements } from './requirement-display';
import type { SwapSource } from './SwapOverview';
import './incoming-item.css';

function ItemLine({ roll }: { roll: IncomingAffix }) {
  const { band, text, affixType, tier, poolRank } = roll;
  const rank = tier ?? poolRank;
  const detail = affixType && rank != null
    ? affixType + ' · ' + (tier == null ? 'estimated tier ' : 'tier ') + rank : band;
  const line = band === 'Socket' ? text : displayModifier(text);
  return <li data-band={band} title={detail + ' · ' + text}>
    {affixType && rank != null && <span className="incoming-tier" data-affix={affixType} aria-hidden="true">
      {affixType === 'prefix' ? 'P' : 'S'}{rank}
    </span>}
    <span className={band === 'Socket' ? 'incoming-socket-label' : 'sr-only'}>{detail} · </span>
    {line.split(/([+−-]?\d+(?:\.\d+)?%?)/).map((part, i) => i % 2 ? <b key={i}>{part}</b> : part)}
  </li>;
}

export function IncomingItem({ source, ring, requirements }: {
  source: SwapSource;
  ring: boolean;
  requirements?: DisplayRequirements;
}) {
  const { item, icon, note, action } = source;
  const name = String(item.name || item.baseType || 'Unnamed item');
  const base = String(item.baseType || '');
  const rarity = String(item.rarity || 'Unknown rarity');
  const catalog = useItems().data?.catalog;
  const rolls = useMemo(() => incomingAffixes(item, catalog), [item, catalog]);
  const estimated = rolls.some(roll => roll.poolRank != null && roll.tier == null);
  const properties = isRecord(item.baseStats) ? itemProperties(item.baseStats) : [];
  const requires = itemRequirements(requirements ?? (isRecord(item.requirements) ? item.requirements : {}));
  const quality = typeof item.quality === 'number' && item.quality > 0 ? item.quality : null;
  return <div className="swap-candidate" data-item-rarity={rarity}>
    <div className="incoming-art">
      <span>{ring ? 'New ring' : 'New item'}</span>
      <Artwork name={name} src={icon} kind="item"/>
    </div>
    <article className="incoming-card" aria-label={name + ' · ' + rarity}>
      <header className="item-banner">
        <ItemFinial rarity={rarity}/>
        <div>
          <h3>{name}</h3>
          {base && base !== name && <p>{base}</p>}
        </div>
        <ItemFinial rarity={rarity}/>
      </header>
      <div className="incoming-properties">
        <div>{rarity} {ring ? 'Ring' : String(item.itemClass || '')}</div>
        {quality != null && <div>Quality{item.qualityType ? ' (' + item.qualityType + ')' : ''} <b>+{quality}%</b></div>}
        {properties.map(({ label, value }) => <div key={label}>Base {label} <b>{value}</b></div>)}
      </div>
      <div className="incoming-requirements">
        <div>Item Level <b>{typeof item.itemLevel === 'number' ? item.itemLevel : 'unknown'}</b></div>
        {requires && <div>Requires <b>{requires}</b></div>}
      </div>
      {rolls.length ? <ul className="swap-incoming" aria-label="New item modifiers">
        {rolls.map((roll, index) => <ItemLine key={index} roll={roll}/>)}
      </ul> : <p>No recorded modifiers.</p>}
    </article>
    <div className="incoming-caption">
      {note && <span>{note}</span>}
      {estimated && <span title="P for prefix, S for suffix. Estimated by required modifier level within each family on this base.">
        Estimated tiers
      </span>}
    </div>
    {action && <div className="swap-save">{action}</div>}
  </div>;
}
