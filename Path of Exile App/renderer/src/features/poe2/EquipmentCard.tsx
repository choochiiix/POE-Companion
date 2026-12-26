import { useMemo, type ReactNode } from 'react';
import type { Engine, Item } from '../../../../crafting-engine/poe2/engine.ts';
import { Artwork } from './Artwork';
import { ItemCard } from './ItemCard';
import { useItemDataDemand, useItems } from './ItemWorkspace';
import { buildItemInstance, craftedSnapshot } from './item-editor/item-bridge';

type Props = { item: Record<string, unknown>; source?: string } |
  { craft: Item; engine: Engine };

// All equipment views use the same display model. Never infer raw rolls from a
// saved item's adjusted text, or change what is passed to equip / save actions.
export function EquipmentCard(props: Props) {
  useItemDataDemand();
  const data = useItems()?.data;
  const craft = 'craft' in props ? props.craft : undefined;
  const engine = 'engine' in props ? props.engine : undefined;
  const live = useMemo(() => {
    if (!craft || !engine) return;
    return data ? craftedSnapshot(data, craft) : {
      item: buildItemInstance(craft, engine, 'preview', 0),
      status: 'reference' as const, warnings: [],
    };
  }, [craft, engine, data]);
  const snapshot = live ?? ('item' in props && {
    item: props.item, status: 'reference' as const, warnings: [],
  });
  if (!snapshot) return null;
  return <ItemCard snapshot={snapshot} data={data}
    source={'craft' in props ? 'Current craft' : props.source ?? 'Item reference'}/>;
}

type SummaryItem = {
  name?: unknown; rarity?: unknown; baseType?: unknown; itemClass?: unknown; icon?: unknown;
};

export function EquipmentSummary({ item, label, children }: {
  item: SummaryItem; label?: string; children?: ReactNode;
}) {
  const name = String(item.name ?? item.baseType ?? 'Equipment');
  const icon = typeof item.icon === 'string' && /^\/poe2\/items\/art\/[\w-]+\.webp$/.test(item.icon)
    ? item.icon : null;
  const rarity = String(item.rarity ?? 'Normal');
  const description = [rarity, item.baseType !== name && item.baseType, item.itemClass]
    .filter(Boolean).join(' · ');
  return <span className="equipment-summary" role="group" data-item-rarity={rarity}
    aria-label={`${label ?? name} · ${description}`} title={`${label ?? name} · ${description}`}>
    <Artwork kind="item" name={name} src={icon}/>
    <span className="equipment-summary-copy">
      <strong>{label ?? name}</strong>
      <small>{description}</small>
      {children}
    </span>
  </span>;
}
