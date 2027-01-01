import { Artwork } from './Artwork';
import type { ItemData, StoredItemSnapshot } from './item-editor/item-bridge';
import { isRecord, EQUIPMENT_SLOTS } from './character-model';
import { displayModifier, itemProperties, itemRequirements, percentRoll } from './item-card-model';
import './item-card.css';

export function ItemFinial({ rarity }: { rarity: string }) {
  const ornate = rarity === 'Rare' || rarity === 'Unique';
  return (
    <svg className="item-finial" aria-hidden="true" viewBox="0 0 64 64" fill="none"
      stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M61 2H33C16 2 3 15 3 32s13 30 30 30h28M42 5H32C18 5 7 17 7 32s11 27 25 27h10"/>
      {[1, -1].map(direction => (
        <g key={direction} transform={direction === 1 ? undefined : 'translate(0 64) scale(1 -1)'}>
          <path d="M2 31V2h29Q8 6 2 31Z" fill="currentColor" fillOpacity=".18"/>
          {ornate && <>
            <path d="M10 32Q23 30 28 18C31 9 19 10 20 17c.5 4 6 3 5 0M13 30Q10 21 18 16Q14 25 19 25"/>
            <path d="M25 27Q30 19 39 20Q36 27 25 27ZM29 30Q39 24 47 28L39 31Z" fill="currentColor" fillOpacity=".62"/>
            <path d="M23 28Q32 27 34 14Q27 18 23 28" />
          </>}
        </g>
      ))}
      <path d="M7 32H55" opacity=".6"/>
      <path d="M9 32 20 24 31 32 20 40Z" fill="#17151a"/>
      <path d="m14 32 6-5 6 5-6 5Z" fill="currentColor"/>
      <path d="m44 32 4-3 4 3-4 3Z" fill="currentColor"/>
    </svg>
  );
}

export function ItemCard({ snapshot, data, source }: { snapshot: StoredItemSnapshot; data?: ItemData; source?: string }) {
  const { item, raw } = snapshot;
  const name = String(item.name);
  const baseType = String(item.baseType);
  const rarity = String(item.rarity);
  const id = item.itemId ?? item.id;
  const base = data?.catalog.bases.find(b => b.id === (item.baseId ?? id));
  const unique = data?.uniques?.find(u => u.id === id);
  const flavour = unique?.flavorText || (typeof item.flavorText === 'string' ? item.flavorText : '');
  const stats = isRecord(item.baseStats) ? item.baseStats : {};
  const properties = itemProperties(stats);
  const requires = itemRequirements(isRecord(item.requirements) ? item.requirements : {});
  const level = item.itemLevel ?? (item.crafted ? item.level : undefined);
  const slots = EQUIPMENT_SLOTS.filter(s => base?.allowedSlots.includes(s.key));
  const lines = (key: string) => Array.isArray(item[key]) ? item[key].filter(isRecord) : [];
  // Some archived uniques encode the implicit count as the first line of one modifier list.
  // Split only a complete, recognized list for display. Keep the source snapshot intact.
  const listed = lines('explicit');
  const nativeImplicit = lines('implicit');
  const count = Number(/^Implicits: (\d+)$/.exec(String(listed[0]?.text))?.[1]);
  const split = rarity === 'Unique' && !nativeImplicit.length && count > 0 && count < listed.length;
  const implicit = split ? listed.slice(1, count + 1) : nativeImplicit;
  const explicit = split ? listed.slice(count + 1) : listed;
  const affixName = (type: string) => {
    const line = explicit.find(m => m.affixType === type);
    return line && line.name !== line.id ? line.name : undefined;
  };
  const title = name !== rarity + ' ' + baseType ? name : rarity === 'Magic' && (raw || item.crafted === true)
    ? [affixName('prefix'), baseType, affixName('suffix')].filter(Boolean).join(' ')
    : baseType;
  const subtitle = baseType && baseType !== 'Base type unavailable' && !title.includes(baseType) ? baseType : '';

  function effect(line: Record<string, unknown>, group: string) {
    const text = String(line.text || '');
    if (text && text !== line.id && !text.startsWith('Unresolved · ')) return text;
    const mod = raw || item.crafted === true ? data?.catalog.mods.find(m => m.id === line.id) : undefined;
    const rolled = Array.isArray(line.stats) && line.stats[0];
    if (mod?.text && isRecord(rolled) && rolled.id === mod.stats[0]?.id && rolled.min === rolled.max) {
      const formatted = percentRoll(mod.text, mod.stats, rolled.min);
      if (formatted) return formatted;
    }
    return group + ' effect unavailable';
  }

  const groups = [
    { label: 'Implicit', rows: implicit },
    { label: 'Prefix', rows: explicit.filter(m => m.affixType === 'prefix') },
    { label: 'Suffix', rows: explicit.filter(m => m.affixType === 'suffix') },
    { label: 'Explicit', rows: explicit.filter(m => !['prefix','suffix'].includes(String(m.affixType))) },
  ].filter(group => group.rows.length);
  const sockets = Array.isArray(item.sockets) ? item.sockets : [];
  const unresolved = Array.isArray(item.unresolvedLines) ? item.unresolvedLines : [];
  const pobReference = isRecord(item.pobReference) ? item.pobReference : {};
  const pobProperties = Array.isArray(pobReference.properties) ? pobReference.properties.filter((line): line is string => typeof line === 'string') : [];
  const pobSockets = Array.isArray(pobReference.socketLayout) ? pobReference.socketLayout.filter(isRecord) : [];
  const typedQuality = isRecord(pobReference.typedQuality) ? pobReference.typedQuality.value : undefined;
  const hasQuality = typeof item.quality === 'number' && item.quality > 0;
  return (
    <article className="design-card" data-rarity={rarity} aria-label={name + ' item preview'}>
      <div className="item-tooltip">
        <header className="item-banner">
          <ItemFinial rarity={rarity}/>
          <div>
            <span className="item-rarity">{rarity}</span>
            <h3>{title}</h3>
            {subtitle && <div className="item-subtitle">{subtitle}</div>}
          </div>
          <ItemFinial rarity={rarity}/>
        </header>
        <div className="item-face">
          <div className={source === 'Current craft' ? 'item-band poe2-craft-item-title' : 'item-band'}>
            <div className="item-class">{String(item.itemClass)}</div>
            {hasQuality && <div><b className="item-enchanted">Quality +{String(item.quality)}%</b>
              {item.qualityType ? ' · ' + item.qualityType : ''}</div>}
            {properties.length > 0 && <dl aria-label="Base properties">
              {properties.map(({ label, value }) => <div key={label}>
                <dt>{label}</dt> <dd>{value}</dd>
              </div>)}
            </dl>}
          </div>
          {requires && <div className="item-band">Requires <b>{requires}</b></div>}
          {groups.map(({ label, rows }) => (
            <div className="item-band item-enchanted" key={label} role="group" aria-label={label}>
              {rows.map((line, i) => (
                <div className={source === 'Current craft' ? 'item-effect poe2-craft-mod' : 'item-effect'} key={i} data-locked={!!line.fractured}>
                  {line.fractured ? <strong>◆ Fractured · </strong> : line.crafted ? <strong>Crafted · </strong> : null}
                  {displayModifier(effect(line, label))}
                </div>
              ))}
            </div>
          ))}
          {sockets.length > 0 && <div className="item-band">
            {sockets.map((socket, i) => <div key={i}>
              {isRecord(socket) ? <>
                <b>{String(socket.name)}</b>
                {Array.isArray(socket.effects) && socket.effects.map((line, j) =>
                  <div className="item-enchanted item-effect" key={j}>{String(line)}</div>)}
              </> : 'Empty socket'}
            </div>)}
          </div>}
          {flavour && <div className="item-band item-flavour">{flavour}</div>}
        </div>
      </div>
      <details className="item-inspection">
        <summary>
          <Artwork kind="item" name={name} src={typeof item.icon === 'string' && /^\/poe2\/items\/art\/[\w-]+\.webp$/.test(item.icon) ? item.icon : unique?.icon ?? base?.icon}/>
          <span>{level != null ? 'Item level ' + level + ' · ' : ''}
            {source ?? (raw ? 'Partial design' : 'Reference item')}
            <small>{properties.length ? 'Base stats only · ' : ''}Details &amp; rolls</small>
          </span>
        </summary>
        <div className="item-inspection-body">
          <p>{[item.variant, item.variantId, base?.dropLevel != null && 'Drop level ' + base.dropLevel,
            ...slots.map(s => s.label)].filter(Boolean).join(' · ')}</p>
          <p>Quality {item.quality == null ? 'unknown' : item.quality + '%'} · Sockets {Array.isArray(item.sockets) ? sockets.length : 'unknown'}</p>
          {pobSockets.length > 0 && <div className="item-source-line" aria-label="Imported PoB socket reference">
            <strong>Imported PoB sockets (source reference)</strong>
            {pobSockets.map((socket, index) => <p key={index}>{String(socket.kind)} · {socket.occupant == null ? 'empty or unknown' : String(socket.occupant)}</p>)}
          </div>}
          {pobProperties.length > 0 && <div className="item-source-line" aria-label="Imported PoB properties">
            <strong>Imported PoB properties (source reference)</strong>
            {pobProperties.map((property, index) => <p key={index}>{property}</p>)}
            {typeof pobReference.catalyst === 'string' && <p>Catalyst: {pobReference.catalyst} · {String(pobReference.catalystQuality ?? typedQuality ?? 'quality unknown')}%</p>}
          </div>}
          {snapshot.warnings.map((warning, i) => <p key={i}>{warning}</p>)}
          <p>Additional requirements and local effects may be missing.</p>
          {groups.map(({ label, rows }) => <div key={label}>
            <strong>{label}</strong>
            {rows.map((line, i) => {
              const roll = (label === 'Implicit' ? raw?.implicitRolls : raw?.modifiers)?.find(r => r.id === line.id);
              const mod = data?.catalog.mods.find(m => m.id === line.id);
              return <div key={i} className="item-source-line">
                {mod && <p>{mod.name} · Tier {mod.tier || 'unknown'} · Mod level {mod.levelRange?.min ?? mod.requiredLevel ?? 'unknown'}</p>}
                {String(line.text || 'Unresolved')} <code>{String(line.id)}</code>
                {roll && Object.entries(roll.values).map(([key, value]) =>
                  <code key={key}>Raw {key} · {value}</code>)}
              </div>;
            })}
          </div>)}
          <code>{String(id)}</code>
          {Object.entries(stats).map(([key,value]) => <code key={key}>{key} · {String(value)}</code>)}
        </div>
      </details>
      {unresolved.length > 0 && <div className="item-unresolved">Unresolved · {unresolved.join(' · ')}</div>}
      {typeof item.clipboardText === 'string' && <details><summary>Original clipboard text</summary><pre>{item.clipboardText}</pre></details>}
    </article>
  );
}
