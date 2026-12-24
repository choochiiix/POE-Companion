import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Artwork } from '../Artwork';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { ItemRecord } from '../theory-data';
import { itemContext } from './item-context';
import './item-trial.css';

type Props = {
  build: Build;
  item: ItemRecord;
  data: Poe2CalculationData;
  onStage: (changes: Build) => void;
  initiallyExpanded?: boolean;
};

export function ItemTrial({ build, item, data, onStage, initiallyExpanded = false }: Props) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [variant, setVariant] = useState<{ itemId: string; id: string }>();
  const [destination, setDestination] = useState<{ itemId: string; key: string }>();
  const chosenVariant = variant?.itemId === item.id ? variant.id : undefined;
  const context = useMemo(() => expanded ? itemContext(build, item, data, chosenVariant) : undefined,
    [expanded, build, item, data, chosenVariant]);
  const selected = context?.slots.find(slot => destination?.itemId === item.id && slot.key === destination.key) ??
    context?.slots.find(slot => slot.changes) ?? context?.slots[0];
  const requirements = context?.requirements;

  return <section className="theory-item-trial" aria-label={item.name + ' equipment trial'}>
    <Button size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Hide equipment trial' : 'Try on active character'}
    </Button>
    {expanded && context && <div className="theory-item-trial-body">
      <header className="theory-item-trial-heading">
        <Artwork kind="item" src={item.icon} name={item.name}/>
        <div><strong>{item.name}</strong><small>{item.baseType ?? item.itemClass ?? 'Unique reference'} · {context.variant || 'Source variant unresolved'}</small></div>
      </header>
      {!!context.variants?.length && context.variants.length > 1 && <label>Source variant
        <Select value={context.variantId ?? ''} onChange={event => setVariant({ itemId: item.id, id: event.target.value })}>
          {context.variants.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </Select>
      </label>}
      <details className="theory-item-trial-effects">
        <summary>Selected variant effects</summary>
        {(['implicit', 'explicit'] as const).map(kind => <div key={kind}>
          <h4>{kind === 'implicit' ? 'Implicit modifiers' : 'Explicit modifiers'}</h4>
          {(context[kind] ?? item[kind] ?? []).length ? <ul>{(context[kind] ?? item[kind] ?? []).map((line, index) => <li key={(line.id ?? '') + ':' + index}>{line.text || line.id || 'Source wording unavailable'}</li>)}</ul>
            : <p className="theory-item-trial-note">None listed</p>}
        </div>)}
      </details>
      {requirements && <div className="theory-item-trial-requirements" aria-label="Item requirements">
        <div><small>Level</small><strong>{requirements.level}</strong></div>
        <div><small>Strength</small><strong>{requirements.strength}</strong></div>
        <div><small>Dexterity</small><strong>{requirements.dexterity}</strong></div>
        <div><small>Intelligence</small><strong>{requirements.intelligence}</strong></div>
      </div>}
      {context.notes.map((note, index) => <p key={index} className="theory-item-trial-note">{note}</p>)}
      {!!context.slots.length && <>
        <label>Equipment slot
          <Select value={selected?.key ?? ''} onChange={event => setDestination({ itemId: item.id, key: event.target.value })}>
            {context.slots.map(slot => <option key={slot.key} value={slot.key}>{slot.label + (slot.changes ? '' : ' · Blocked')}</option>)}
          </Select>
        </label>
        {selected && <>
          <div className="theory-item-trial-replace"><div><small>Currently equipped</small><strong>{selected.replacing}</strong></div>
            <div><small>Candidate</small><strong>{item.name}</strong></div></div>
          {selected.warning && <p className="theory-item-trial-warning" role="status">{selected.warning}</p>}
          <Button size="sm" disabled={!selected.changes} onClick={() => selected.changes && onStage(selected.changes)}>
            {selected.warning && selected.changes ? 'Stage provisional trial' : 'Stage equipment trial'}
          </Button>
        </>}
      </>}
    </div>}
  </section>;
}
