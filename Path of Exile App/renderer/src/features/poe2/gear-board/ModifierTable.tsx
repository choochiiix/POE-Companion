import { Tooltip } from 'radix-ui';
import { useLayoutEffect, useRef } from 'react';
import { EQUIPMENT_SLOTS, type Poe2EquipmentSlot, type Poe2ItemRecord } from '../character-model';
import { displayModifier } from '../item-card-model';
import { distinguishingRolls, modifierTable } from './swap-model';
import './modifier-columns.css';

type Slot = { key: Poe2EquipmentSlot; label: string; item: Poe2ItemRecord | null };

function itemIdentity(item: Poe2ItemRecord | null) {
  const base = String(item?.baseType || '').trim();
  const name = item ? String(item.name || '').trim() || base || 'Unnamed item' : 'Empty slot';
  return { name, base: base === name ? '' : base };
}

// The full incoming name also appears above the table. Only repeat it if it fits intact.
function IncomingColumn({ item }: { item: Poe2ItemRecord }) {
  const { name, base } = itemIdentity(item);
  const identity = ['New', name, base].filter(Boolean).join(' · ');
  const caption = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const row = caption.current!;
    const text = row.firstElementChild!;
    const observer = new ResizeObserver(() => {
      row.dataset.fits = String(text.getBoundingClientRect().width <= row.getBoundingClientRect().width);
    });
    observer.observe(row);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);
  return <th scope="col" className="swap-new" aria-label={identity} title={identity}>
    New<span className="modifier-incoming" ref={caption}><span>{name}</span></span>
  </th>;
}

function ModifierColumn({ slot, rolls, selected, onSelect }: {
  slot: Slot;
  rolls: ReturnType<typeof distinguishingRolls>[number];
  selected: boolean;
  onSelect?: (slot: Poe2EquipmentSlot) => void;
}) {
  const { label, item } = slot;
  const { name, base } = itemIdentity(item);
  const status = item ? ['Equipped', label, item.rarity].filter(Boolean).join(' · ') : label;
  const identity = [status, name, base, ...rolls.map(r => r.value + ' ' + r.label)]
    .filter(Boolean).join(' · ');
  if (!onSelect) return <th scope="col" data-selected={selected} aria-label={identity} title={identity}>
    {item ? 'Equipped' : 'Empty'}<span className="modifier-slot">{label}</span>
  </th>;
  return <th scope="col" data-selected={selected} aria-label={identity}>
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className="modifier-column" aria-label={'Inspect modifiers for ' + label}
          aria-description={identity} aria-pressed={selected} onClick={() => onSelect(slot.key)}>
          {label}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="modifier-preview" data-item-rarity={String(item?.rarity || '')}
          aria-label={identity} align="start" sideOffset={6} collisionPadding={12}>
          <span>{status}</span>
          <strong>{name}</strong>
          {base && <span>{base}</span>}
          {!!rolls.length && <span className="swap-signature">
            {rolls.map(({ label, value }) => <span key={label} data-modifier={label}>
              {value} {label.replace(/ Resistance$/, '')}
            </span>)}
          </span>}
          <Tooltip.Arrow width={12} height={6}/>
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  </th>;
}

export function ModifierTable({ slots, active, candidate, onSelect }: {
  slots: Slot[];
  active: Poe2EquipmentSlot;
  candidate?: Poe2ItemRecord;
  onSelect?: (slot: Poe2EquipmentSlot) => void;
}) {
  const columns = candidate ? [slots.find(slot => slot.key === active) ?? {
    key: active, label: EQUIPMENT_SLOTS.find(slot => slot.key === active)?.label ?? active, item: null,
  }] : slots;
  const items = columns.map(slot => slot.item);
  const lines = modifierTable(items, candidate);
  if (!lines.length) return <p>No modifier lines to compare.</p>;
  const hints = distinguishingRolls(items);
  return <table className="swap-rolls" data-replacement={!!candidate}
    aria-label={candidate ? 'Equipped and incoming modifiers' : 'Equipped modifiers'}>
    <thead><tr>
      <th scope="col">{candidate ? 'Modifier' : 'Equipped modifiers'}</th>
      <Tooltip.Provider delayDuration={100}>
        {columns.map((slot, i) => <ModifierColumn key={slot.key} slot={slot} rolls={hints[i]}
          selected={slot.key === active} onSelect={candidate ? undefined : onSelect}/>)}
      </Tooltip.Provider>
      {candidate && <IncomingColumn item={candidate}/>}
    </tr></thead>
    <tbody>{lines.map((line, i) => <tr key={i} data-modifier={line.label}>
      <th scope="row" title={line.band}>
        <span className="sr-only">{line.band} · </span>{displayModifier(line.label)}
        {line.band === 'Socket' && <small aria-hidden="true" className="modifier-band">Socket</small>}
        {line.band === 'Implicit' && lines.some(other => other.label === line.label && other.band !== line.band) &&
          <small aria-hidden="true" className="modifier-band">Implicit</small>}
      </th>
      {columns.map(({ key }, j) => <td key={key} data-selected={key === active}>{line.before[j] ?? '—'}</td>)}
      {candidate && <td className="swap-new">{line.after ?? '—'}</td>}
    </tr>)}</tbody>
  </table>;
}
