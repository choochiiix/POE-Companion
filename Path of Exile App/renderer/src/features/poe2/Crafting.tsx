import CurrencyPicker from './CurrencyPicker';
import { orbName } from '../../../../crafting-engine/poe2/workshop.ts';
import { qualityBaseMultiplier, scaleQualityValues } from '../../../../crafting-engine/poe2/quality.ts';
import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import CraftingSockets from './CraftingSockets';
import { weaponSetsFor } from './weaponSets';
import {
  CraftSession,
  SeededRng,
  affixCount,
  createEngine,
  createItem,
  definition,
  eligibleMods,
  openAffixCount,
  parseCatalog,
  type Augment,
  type BaseRecord,
  type Catalog,
  type Engine,
  type Item,
  type ModRecord,
  type Rarity,
} from '../../../../crafting-engine/poe2/index.ts';
import './crafting.css';

interface SessionState {
  readonly id: string;
  readonly label: string;
  readonly engine: Engine;
  readonly session: CraftSession;
}


const rarityLabel: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare' };
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const rangeStats = (line: { readonly id: string; readonly min: number | null; readonly max: number | null }) => ({
  id: line.id,
  min: line.min ?? 0,
  max: line.max ?? line.min ?? 0,
});

function displayModText(mod: Pick<ModRecord, 'id' | 'stats' | 'text' | 'name'>, values?: Readonly<Record<string, number>>): string {
  if (!mod.text) return mod.name || mod.id;
  if (!values) return mod.text;
  const rolls = mod.stats.filter(stat => stat.min !== stat.max).flatMap((stat) => {
    const value = values[stat.id];
    return value === undefined ? [] : [value];
  });
  let index = 0;
  return mod.text.replace(/\((-?\d+(?:\.\d+)?)[–-](-?\d+(?:\.\d+)?)\)/g, (match) => {
    const value = rolls[index++];
    return value === undefined ? match : String(value);
  });
}

function isEquipmentBase(base: BaseRecord): boolean {
  return base.allowedSlots.length > 0 && base.modPool.length > 0 &&
    !/heistequipment|flask|charm|waystone|currency|gem|soulcore|socketable/i.test(`${base.category} ${base.itemClass}`);
}

function defaultSlot(base: BaseRecord): string {
  const preferred = ['main-hand', 'helmet', 'body-armour', 'gloves', 'boots', 'belt', 'amulet', 'ring-one', 'off-hand', 'ring-two'];
  return preferred.find((slot) => base.allowedSlots.includes(slot)) || base.allowedSlots[0] || '';
}

function normalizedModifier(mod: ModRecord, values?: Readonly<Record<string, number>>) {
  const stats = mod.stats.map((stat) => {
    const value = values?.[stat.id];
    return value === undefined ? rangeStats(stat) : { id: stat.id, min: value, max: value };
  });
  return {
    id: mod.id,
    name: mod.name || mod.id,
    affixType: mod.affixType,
    tier: mod.tier,
    text: displayModText(mod, values),
    stats,
  };
}

function qualityStats(item: Item) {
  const factor = qualityBaseMultiplier(item);
  return Object.fromEntries(Object.entries(item.base.baseStats).map(([key, value]) =>
    [key, typeof value === 'number' && ['physical_damage_min', 'physical_damage_max', 'armour', 'evasion', 'energy_shield', 'ward'].includes(key)
      ? Math.floor(value * factor + 1e-8) : value]));
}

function implicitLines(item: Item) {
  return item.base.implicit.map((line, index) => {
    const values = scaleQualityValues(item, { tags: line.tags ?? [] }, item.implicitRolls?.[index]?.values ?? {});
    return {
      id: line.id,
      text: displayModText({ ...line, name: null }, values),
      stats: line.stats.map(stat => {
        const value = values[stat.id];
        return value == null ? rangeStats(stat) : { id: stat.id, min: value, max: value };
      }),
    };
  });
}

function buildItemInstance(item: Item, engine: Engine, sessionId: string, revision: number) {
  const implicit = implicitLines(item);
  const explicit = item.modifiers.map(rolled => {
    const mod = definition(engine, rolled.id);
    return { ...normalizedModifier(mod, scaleQualityValues(item, mod, rolled.values)),
      fractured: rolled.id === item.fracturedId, crafted: rolled.id === item.craftedId };
  });
  return {
    itemId: `poe2-crafted-${sessionId}-${revision}`,
    baseId: item.base.id,
    name: `${rarityLabel[item.rarity]} ${item.base.name}`,
    baseType: item.base.baseType,
    itemClass: item.base.itemClass,
    rarity: rarityLabel[item.rarity],
    requirements: {
      level: item.base.requirements.level ?? 0,
      strength: item.base.requirements.strength ?? 0,
      dexterity: item.base.requirements.dexterity ?? 0,
      intelligence: item.base.requirements.intelligence ?? 0,
    },
    implicit,
    explicit,
    modifiers: [...implicit, ...explicit],
    tags: [...item.base.tags],
    level: item.itemLevel,
    baseStats: qualityStats(item),
    quality: item.quality ?? 0,
    qualityType: item.qualityType ?? '',
    icon: item.base.icon,
    sockets: item.sockets.map((socket) => socket ? { ...socket, effects: [...socket.effects] } : null),
    crafted: true,
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The PoE2 crafting action failed.';
}

export default function Crafting({ build, patch, active }: Props) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [itemClass, setItemClass] = useState('');
  const [baseId, setBaseId] = useState('');
  const [itemLevel, setItemLevel] = useState('85');
  const [seed, setSeed] = useState('42');
  const [sessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [modifierSearch, setModifierSearch] = useState('');
  const [modifierType, setModifierType] = useState<'all' | 'prefix' | 'suffix'>('all');
  const [equipSlot, setEquipSlot] = useState('');
  const [sessionCounter, setSessionCounter] = useState(1);

  useEffect(() => {
    let alive = true;
    setLoadError('');
    fetchJson<unknown>('/poe2/items/items.json')
      .then((value) => {
        const data = parseCatalog(value);
        if (alive) {
          setCatalog(data);
          setItemClass((current) => current || data.bases.find(isEquipmentBase)?.itemClass || '');
        }
      })
      .catch((error: unknown) => { if (alive) setLoadError(messageOf(error)); });
    return () => { alive = false; };
  }, [retry]);

  const classes = useMemo(() => [...new Set((catalog?.bases ?? [])
    .filter(isEquipmentBase).map((base) => base.itemClass))].sort((a, b) => a.localeCompare(b)), [catalog]);
  const bases = useMemo(() => (catalog?.bases ?? []).filter((base) =>
    isEquipmentBase(base) && base.itemClass === itemClass,
  ).sort((a, b) => a.name.localeCompare(b.name)), [catalog, itemClass]);
  const selectedBase = bases.find((base) => base.id === baseId) ?? bases[0];
  const currentSession = sessions.find((entry) => entry.id === activeSessionId);
  const item = currentSession?.session.item;
  const engine = currentSession?.engine;
  const open = item && engine ? openAffixCount(engine, item) : 0;
  const candidates = useMemo(() => {
    if (!item || !engine) return [];
    const term = modifierSearch.trim().toLowerCase();
    return eligibleMods(engine, item)
      .map(({ mod }) => mod)
      .filter((mod) => modifierType === 'all' || mod.affixType === modifierType)
      .filter((mod) => !term || `${mod.name || ''} ${mod.text || ''} ${mod.family || ''} ${mod.id}`.toLowerCase().includes(term))
      .sort((left, right) => (left.name || left.id).localeCompare(right.name || right.id));
  }, [engine, item, modifierSearch, modifierType, revision]);

  function createSession() {
    try {
      if (!catalog || !selectedBase) throw new Error('Choose an equipment base from the local catalog.');
      const level = Number(itemLevel);
      const randomSeed = Number(seed);
      if (!Number.isSafeInteger(level) || level < 1 || level > 100)
        throw new Error('Item level must be an integer from 1 to 100.');
      if (!Number.isSafeInteger(randomSeed) || randomSeed < 0 || randomSeed > 0xffffffff)
        throw new Error('Seed must be an integer from 0 to 4294967295.');
      const baseDropLevel = selectedBase.dropLevel ?? selectedBase.level ?? 1;
      if (level < baseDropLevel) throw new Error(`Item level must be at least this base's drop level (${baseDropLevel}).`);
      const nextEngine = createEngine(catalog, selectedBase);
      const nextItem = createItem(selectedBase, level);
      const id = `s${sessionCounter}`;
      const nextSession: SessionState = {
        id,
        label: selectedBase.name,
        engine: nextEngine,
        session: new CraftSession(nextEngine, nextItem, new SeededRng(randomSeed)),
      };
      setSessions((current) => [...current, nextSession]);
      setActiveSessionId(id);
      setEquipSlot(defaultSlot(selectedBase));
      setSessionCounter((current) => current + 1);
      setModifierSearch('');
      setStatus(`Created ${selectedBase.name} · item level ${level} · seed ${randomSeed}.`);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function runCurrency(currency: string) {
    if (!currentSession) return;
    try {
      const result = currentSession.session.apply(currency);
      setStatus(result.ok ? `Applied ${orbName(currency)}.` : result.reason);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function undo() {
    if (!currentSession) return;
    if (currentSession.session.undo()) {
      setStatus('Undid the last action and restored the crafting seed.');
      setRevision((current) => current + 1);
    }
  }

  function insertAugment(augment: Augment, index: number) {
    if (!currentSession) return;
    try {
      currentSession.session.socket(augment, index);
      setStatus(`${augment.name} placed in socket ${index + 1}.`);
      setRevision((current) => current + 1);
    } catch (error) {
      setStatus(messageOf(error));
    }
  }

  function equip() {
    if (!currentSession || !item || !engine || !equipSlot) return;
    if (!active) {
      setStatus('Open the PoE2 Crafting route before equipping an item.');
      return;
    }
    if (!item.base.allowedSlots.includes(equipSlot)) {
      setStatus('That slot is not supported by this item base.');
      return;
    }
    const nextItem = buildItemInstance(item, engine, currentSession.id, revision + 1);
    if (equipSlot === 'main-hand' || equipSlot === 'off-hand') {
      const weaponSet = build.weaponSet === 2 || build.weaponSet === '2' ? '2'
        : build.weaponSet === 3 || build.weaponSet === '3' ? '3' : '1';
      if (!weaponSetsFor(build).includes(Number(weaponSet) as 1 | 2 | 3)) {
        setStatus('Weapon set 3 requires the Manifold Master passive for the Duelist Master at Arms.');
        return;
      }
      const weaponSets = asRecord(build.weaponSets);
      const activeSet = asRecord(weaponSets[weaponSet]);
      patch({
        weaponSets: { ...weaponSets, [weaponSet]: { ...activeSet, [equipSlot]: nextItem } },
        weaponSet: Number(weaponSet),
      });
    } else {
      const equipment = asRecord(build.equipment);
      patch({ equipment: { ...equipment, [equipSlot]: nextItem } });
    }
    setStatus(`Equipped ${nextItem.name} in ${equipSlot.replaceAll('-', ' ')}.`);
  }

  const activeBuildSlot = item?.base.allowedSlots.includes(equipSlot) ?? false;
  const cap = item?.rarity === 'normal' ? 0 : item?.rarity === 'magic' ? 1 : item?.base.itemClass === 'Jewel' ? 2 : 3;

  return (
    <div id="poe2CraftingPanel" className="poe2-crafting">
      <header className="page-heading">
        <div>
          <span className="eyebrow">POE2 ITEM WORKSHOP · OFFLINE {catalog?.patch || 'DATA'}</span>
          <h1>Crafting</h1>
        </div>
      </header>

      <p className="poe2-crafting-status" role={loadError ? 'alert' : 'status'}>
        {loadError ? <>{loadError} <Button variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>Retry data load</Button></>
          : catalog ? `PoE2 ${catalog.patch} · ${catalog.bases.length.toLocaleString()} bases · ${catalog.mods.length.toLocaleString()} modifier records · ${sessions.length} local craft sessions`
          : 'Loading the local PoE2 item catalog…'}
      </p>

      <Panel title="Start another item">
        <div className="poe2-craft-setup">
          <label>Item class
            <SpringSelect aria-label="Item class" value={classes.includes(itemClass) ? itemClass : classes[0] || ''}
              onChange={(event) => { setItemClass(event.target.value); setBaseId(''); }}>
              {classes.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </SpringSelect>
          </label>
          <label>Base item
            <SpringSelect aria-label="Base item" value={selectedBase?.id || ''} onChange={(event) => setBaseId(event.target.value)}>
              {bases.map((base) => <option key={base.id} value={base.id}>{base.name}{base.dropLevel ? ` · base level ${base.dropLevel}` : ''}</option>)}
            </SpringSelect>
          </label>
          <label>Item level
            <Input aria-label="Item level" type="number" min={selectedBase?.dropLevel ?? 1} max={100}
              value={itemLevel} onChange={(event) => setItemLevel(event.target.value)} />
          </label>
          <label>Seed
            <Input aria-label="Craft seed" type="number" min={0} max={4294967295} value={seed}
              onChange={(event) => setSeed(event.target.value)} />
          </label>
          <Button disabled={!catalog || !selectedBase} onClick={createSession}>Create session</Button>
        </div>
        <small className="poe2-craft-note">New sessions are independent and kept in memory until this app refreshes. Seeded outcomes are repeatable; no crafting history is written to a save.</small>
      </Panel>

      {sessions.length > 0 && <nav className="poe2-craft-tabs" aria-label="Crafting sessions">
        {sessions.map((entry) => <Button key={entry.id} variant={entry.id === activeSessionId ? 'secondary' : 'outline'}
          aria-pressed={entry.id === activeSessionId} onClick={() => {
            setActiveSessionId(entry.id); setEquipSlot(defaultSlot(entry.engine.base)); setModifierSearch('');
          }}>
          {entry.label} · {rarityLabel[entry.session.item.rarity]}
        </Button>)}
      </nav>}

      {currentSession && item && engine ? <>
        <div className="poe2-craft-layout">
          <Panel title="Current item" description={`${engine.patch} · Item level ${item.itemLevel} · ${item.base.itemClass}`}>
            <div className="poe2-craft-item" data-rarity={item.rarity}>
              <div className="poe2-craft-item-title">
                {item.base.icon ? <img src={item.base.icon} alt="" width="56" height="56" loading="lazy" /> : <span className="poe2-craft-no-art">POE2</span>}
                <div><span className="eyebrow">{item.base.itemClass}</span><h2>{rarityLabel[item.rarity]} {item.base.name}</h2>
                  <p>{item.itemLevel} item level · {affixCount(engine, item, 'prefix')}/ {cap} prefixes · {affixCount(engine, item, 'suffix')}/{cap} suffixes</p>
                  {!!item.quality && <p>Quality +{item.quality}% · {item.qualityType}</p>}
                  {!!item.quality && qualityBaseMultiplier(item) > 1 && <p>{Object.entries(qualityStats(item))
                    .filter(([key]) => ['armour', 'energy_shield', 'evasion', 'ward', 'physical_damage_min', 'physical_damage_max'].includes(key))
                    .map(([key, value]) => key.replaceAll('_', ' ') + ' ' + String(value)).join(' · ')}</p>}</div>
              </div>
              {item.base.implicit.length > 0 && <div className="poe2-craft-implicits">
                {implicitLines(item).map((line) => <p key={line.id}>{line.text || line.id}</p>)}
              </div>}
              {item.modifiers.length === 0 ? <p className="muted">No explicit modifiers.</p>
                : item.modifiers.map((rolled) => {
                  const mod = definition(engine, rolled.id);
                  return <article key={mod.id} className="poe2-craft-mod">
                    <div><strong>{rolled.id === item.fracturedId ? 'Fractured · ' : rolled.id === item.craftedId ? 'Crafted · ' : ''}{mod.name || mod.id}</strong><small>{mod.affixType} · Tier {mod.tier || 'unknown'} · {mod.levelRange?.min === null ? 'level unknown' : `mod level ${mod.levelRange?.min ?? mod.requiredLevel ?? 0}`}</small></div>
                    <p>{displayModText(mod, scaleQualityValues(item, mod, rolled.values))}</p>

                  </article>;
                })}
              {item.base.itemClass !== 'Jewel' && <div className="poe2-craft-equip">
                <label>Equip destination
                  <SpringSelect aria-label="Equip destination" value={equipSlot}
                    onChange={(event) => setEquipSlot(event.target.value)}>
                    {item.base.allowedSlots.map((slot) => <option key={slot} value={slot}>{slot.replaceAll('-', ' ')}</option>)}
                  </SpringSelect>
                </label>
                <Button variant="outline" disabled={!activeBuildSlot || !active} onClick={equip}>Equip in PoE2 build</Button>
              </div>}
            </div>

            <CurrencyPicker key={currentSession.id} engine={engine} item={item}
              omen={currentSession.session.activeOmen} onApply={runCurrency}
              onOmen={name => {
                currentSession.session.toggleOmen(name);
                setRevision(value => value + 1);
                setStatus(currentSession.session.activeOmen ? name + ' armed.' : 'Omen disarmed.');
              }} />
            <div className="poe2-craft-actions">
              <Button variant="outline" disabled={!currentSession.session.history.length} onClick={undo}>Undo last action</Button>
              <span role="status" aria-live="polite">{status}</span>
            </div>
            {item.base.itemClass !== 'Jewel' && <CraftingSockets item={item} onSocket={insertAugment} />}
          </Panel>

          <Panel title="Eligible modifiers" description={`${candidates.length} candidates · ${open} open affix slots`}>
            <label className="poe2-craft-filter">Filter candidates
              <Input type="search" value={modifierSearch} placeholder="Search mod text, family, or ID"
                onChange={(event) => setModifierSearch(event.target.value)} />
            </label>
            <div className="poe2-craft-affix-filters" role="group" aria-label="Modifier type">
              {(['all', 'prefix', 'suffix'] as const).map((type) => <Button key={type} size="sm"
                variant={modifierType === type ? 'secondary' : 'outline'} aria-pressed={modifierType === type}
                onClick={() => setModifierType(type)}>{type === 'all' ? 'All affixes' : `${type[0].toUpperCase()}${type.slice(1)}s`}</Button>)}
            </div>
            <div className="poe2-craft-candidate-list">
              {candidates.length ? candidates.map((mod) => <article key={mod.id}>
                <div><strong>{mod.name || mod.id}</strong><small>{mod.affixType} · Tier {mod.tier || 'unknown'} · mod level {mod.levelRange?.min ?? mod.requiredLevel ?? 0}</small></div>
                <p>{mod.text || 'No modifier text in the source record.'}</p>
                <details><summary>Inspect modifier</summary><dl><div><dt>Record ID</dt><dd>{mod.id}</dd></div>
                  <div><dt>Family</dt><dd>{mod.family || '—'}</dd></div>
                  <div><dt>Required level</dt><dd>{mod.requiredLevel ?? '—'}</dd></div>
                  <div><dt>Item level range</dt><dd>{mod.levelRange?.min ?? '—'}–{mod.levelRange?.max ?? '—'}</dd></div>
                  {!!mod.tags.length && <div><dt>Tags</dt><dd>{mod.tags.join(', ')}</dd></div>}</dl></details>
              </article>) : <p className="muted">No eligible modifiers match this item state and filter.</p>}
            </div>
          </Panel>
        </div>

        <div className="poe2-craft-lower">
          <Panel title="Session history" description="In-memory only · undo restores the seeded random state">
            <p>{Object.entries(currentSession.session.spent).map(([currency, count]) =>
              `${orbName(currency)}: ${count}`,
            ).join(' · ') || 'No currency used.'}</p>
            {currentSession.session.history.length > 0 ? <ol>
              {currentSession.session.history.map((entry, index) => <li key={`${entry.kind}-${index}`}>
                {entry.kind === 'currency' ? [entry.omen, orbName(entry.currency)].filter(Boolean).join(' + ') : `Socketed ${entry.augment.name} in slot ${entry.index + 1}`}
              </li>)}
            </ol> : <p className="muted">Use a currency or an Augment socket to start this session's history.</p>}
          </Panel>
          <Panel title="Model notes" description="Seeded craft previews do not present game odds">
            <ul>
              <li>Base links, tags, affix groups, and modifier levels come from the pinned local item export.</li>
              <li>The export records which tags allow a modifier, but not its real spawn odds. For a seeded roll this preview selects uniformly from currently eligible modifier IDs.</li>
              <li>Numeric values are sampled independently from the exported minimum and maximum ranges; linked values and hidden spawn odds are unavailable.</li>
              <li>Quality gain is estimated at 1% per use. Catalyst scaling covers tagged rolls. Caster skill quality is excluded.</li>
              <li>Only one Omen can be armed at a time. Homogenising matches shared modifier tags. Reference entries have no simulated outcome.</li>
            </ul>
          </Panel>
        </div>
      </> : catalog ? <Panel title="Crafting sessions"><p>Create a session to start a PoE2 item. Each tab retains its own item, seed, history, and undo state while the workspace remains open.</p></Panel> : null}
    </div>
  );
}
