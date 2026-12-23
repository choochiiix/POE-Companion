import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { maxSocketCount, canApply, previewSocket, type Item, type Engine } from '../../../../crafting-engine/poe2/engine.ts';
import { getAugmentSpecialRule } from '../../../../crafting-engine/poe2/augment-special.ts';
import { socketTargetClass } from '../../../../crafting-engine/poe2/augments.ts';
import { augmentTarget } from './augments';
import { CraftArt } from './CurrencyPicker';
import type { Library, LibraryEntry } from './workshop-model';

export default function CraftingSockets({ entry, library, engine, item, index, select, insert, add, preview }: {
  engine: Engine; entry: LibraryEntry; library: Library; item: Item; index: number; select: (index: number) => void;
  insert: (id: string) => void; add: () => void; preview: (id: string) => React.ReactNode;
}) {
  const aug = entry.augment!;
  const effectClass = socketTargetClass(item.base);
  const target = augmentTarget(aug, effectClass, item.base.tags);
  const result = previewSocket(engine, item, aug.id, index);
  const special = getAugmentSpecialRule(aug.id);
  const previous = item.sockets[index];
  const reason = result.ok ? undefined : result.reason;
  return <>
    {item.sockets.length > 0 && <label>Socket
      <SpringSelect aria-label="Augment socket" value={String(index)} onChange={e => select(Number(e.target.value))}>
        {item.sockets.map((s, i) => <option key={i} value={i}>{(i + 1) + ' · ' + (s?.name ?? 'Empty')}</option>)}
      </SpringSelect></label>}
    {item.sockets.length < maxSocketCount(item) && canApply(engine, item, 'artificer').ok &&
      <Button size="sm" variant="outline" onClick={add}>
        <CraftArt entry={library.get('artificer')} size={25}/>Add socket with Artificer’s Orb
      </Button>}
    {target && <div className="ws-effect">
      <strong>On {item.base.itemClass}{effectClass !== item.base.itemClass && ' · ' + effectClass + ' effects'}</strong>
      {[...new Set(target.effects)].map(text => <p key={text}>{text}</p>)}
      {target.bonded.length > 0 && <div><small>Bonded only · excluded from plain bonuses</small>
        {[...new Set(target.bonded)].map(text => <p key={text}>{text}</p>)}</div>}
    </div>}
    <details><summary>All target effects</summary>
      {aug.targets.map(t => <div key={t.category}><strong>{t.category}</strong>
        {t.effects.map(s => <p key={s}>{s}</p>)}
        {t.bonded.map(s => <p key={s}>Bonded · {s}</p>)}
      </div>)}
    </details>
    <small>{aug.level ? 'Character level ' + aug.level : 'No character level shown'}
      {aug.limit ? ' · Limit ' + aug.limit : ''}</small>
    {special?.socketBound && <small>Socket-bound · cannot be replaced or recovered</small>}
    {result.ok && result.item.special?.destroyed && <p className="ws-warning">Destroys this item and its socketed augments. Creates {result.secondaryAugments?.[0]?.name}.</p>}
    {result.ok && result.item.socketTopology && <p className="ws-warning">Destroys all Augment sockets and their contents to create one Jewel socket.</p>}
    {reason ? <p className="ws-warning">{reason}</p> : previous ?
      <p className="ws-warning">Replacing {previous.name} destroys the previous augment.</p> : null}
    <Button disabled={!!reason} onClick={() => insert(aug.id)}>
      {result.ok && result.item.special?.destroyed ? 'Destroy item and create Rune' :
        result.ok && result.item.socketTopology ? 'Convert to Jewel socket' :
        special?.kind === 'rune-upgrade' ? 'Upgrade socketed Rune' : previous ? 'Replace augment' : 'Insert augment'}
    </Button>
    {!reason && preview(aug.id)}
  </>;
}
