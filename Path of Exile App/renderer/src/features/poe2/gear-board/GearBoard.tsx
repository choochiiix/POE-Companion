import { useEffect, useId, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { CharacterIcon, CircleDot, Gem, InfoIcon, Layers, Plus, Shield, Sword } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { EquipmentCard } from '../EquipmentCard';
import { CaptureItem } from '../ItemWorkspace';
import { characterPortrait, equipmentItems, isRecord, normalizeCharacterIdentity, type Poe2CharacterData, type Poe2EquipmentSlot } from '../character-model';
import { adaptPoe2Build, type Poe2CalculationData } from '../calculations-adapter';
import { calculatePoe2 } from '../../../../../calculation-engine/poe2/index.ts';
import type { Build } from '../platform';
import { gearBoardRows } from './model';
import { GearSwap } from './GearSwap';
import { GearLocker } from './GearLocker';
import './gear-board.css';

type Props = { build: Build; onPick: (slot: Poe2EquipmentSlot) => void };
type GearRow = ReturnType<typeof gearBoardRows>['rows'][number];

const placeholderIcons = {
  helmet: Shield, 'body-armour': Shield, gloves: Layers, boots: Layers, belt: Layers, amulet: Gem,
  'ring-one': CircleDot, 'ring-two': CircleDot, 'ring-three': CircleDot, 'main-hand': Sword, 'off-hand': Shield,
};

function validCharacterData(value: unknown): value is Poe2CharacterData {
  return isRecord(value) && value.game === 'poe2' && Array.isArray(value.classes) &&
    value.classes.every(row => isRecord(row) && typeof row.name === 'string' &&
      typeof row.treeIndex === 'number' && Array.isArray(row.ascendancies) &&
      row.ascendancies.every(ascendancy => isRecord(ascendancy) && typeof ascendancy.id === 'string' &&
        typeof ascendancy.name === 'string'));
}

function useGearSources() {
  const [characters, setCharacters] = useState<Poe2CharacterData>();
  const [catalog, setCatalog] = useState<ReturnType<typeof equipmentItems>>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setError('');
    fetchJson<unknown>('/poe2/character/classes.json').then(value => {
      if (!validCharacterData(value)) throw Error('Class artwork sources are unavailable.');
      if (live) setCharacters(value);
    }).catch(error => { if (live) setError(String(error)); });
    fetchJson<unknown>('/poe2/items/items.json').then(value => {
      if (!isRecord(value) || !Array.isArray(value.bases) || !Array.isArray(value.uniques))
        throw Error('Item artwork sources are unavailable.');
      if (live) { setCatalog(equipmentItems(value)); setCatalogReady(true); }
    }).catch(error => { if (live) setError(String(error)); });
    return () => { live = false; };
  }, [attempt]);
  return { characters, catalog, catalogReady, error, retry: () => retry(n => n + 1) };
}

function Slot({ row, set, inspected, onPick, onInspect, requirements, inspectorId }: {
  row: GearRow; set: number; inspected: boolean;
  onPick: () => void; onInspect: () => void; requirements?: string; inspectorId: string;
}) {
  const { item } = row;
  const name = String(item?.name ?? item?.baseType ?? 'Empty');
  const rarity = typeof item?.rarity === 'string' ? item.rarity : undefined;
  const Placeholder = placeholderIcons[row.key];
  return <article className="gear-board-slot" style={{ gridArea: row.key }} data-side={row.side}
    data-filled={Boolean(item)} data-weapon={row.weapon} data-inspected={inspected} data-item-rarity={rarity}>
    <button type="button" className="gear-board-pick" onClick={onPick}
      disabled={!row.available}
      aria-label={item ? 'Change ' + row.label + ': ' + name : 'Choose item for ' + row.label}
      aria-description={requirements}
      title={item ? 'Change ' + name : 'Choose ' + row.label}>
      <span className="gear-board-tile">
        {row.icon || item ? <Artwork src={row.icon} name={item ? name : row.label} kind="item"/> :
          <Placeholder size={28} aria-hidden="true"/>}
        {!item && <span className="gear-board-add"><Plus size={13} aria-hidden="true"/></span>}
      </span>
      <span className="gear-board-slot-copy">
        <span className="gear-board-slot-label">{row.label}{row.weapon ? ' · Set ' + set : ''}</span>
        {item && <strong>{name}</strong>}
        {!row.available ? <small>Inactive · requires Unfurled Finger (34785)</small>
          : item && <small>{[rarity, typeof item.itemLevel === 'number' ? 'iLvl ' + item.itemLevel : item.itemClass]
            .filter(Boolean).join(' · ')}</small>}
        {requirements && <small className="gear-board-requirement">{requirements}</small>}
      </span>
    </button>
    {item && <button type="button" className="gear-board-info" aria-label={'Inspect ' + name + ' (' + row.label + ')'}
      title={'Inspect ' + name} aria-expanded={inspected} aria-controls={inspected ? inspectorId : undefined} onClick={onInspect}>
      <InfoIcon size={15} aria-hidden="true"/>
    </button>}
  </article>;
}

export function GearBoard({ build, onPick }: Props) {
  const { characters, catalog, catalogReady, error, retry } = useGearSources();
  const [inspected, inspect] = useState<Poe2EquipmentSlot>();
  const heading = useId();
  const inspectorId = useId();
  const board = useMemo(() => gearBoardRows(build, catalog), [build, catalog]);
  const identity = normalizeCharacterIdentity(build, characters?.classes ?? []);
  const className = characters ? identity.className : typeof build.className === 'string' && build.className ? build.className : identity.className;
  const ascendancy = characters ? identity.ascendancy : typeof build.ascendancy === 'string' ? build.ascendancy : '';
  const cls = characters?.classes.find(row => row.name === identity.className);
  const portrait = characterPortrait(cls, identity.ascendancy);
  const count = board.rows.filter(row => row.item).length;
  const current = board.rows.find(row => row.key === inspected && row.item);
  const result = useMemo(() => {
    if (!characters || !catalogReady || !count) return;
    try {
      const data: Poe2CalculationData = { characters, items: { bases: catalog } };
      return calculatePoe2(adaptPoe2Build(build, data));
    } catch { return; }
  }, [build, characters, catalog, catalogReady, count]);

  function requirements(row: GearRow) {
    if (!row.item || !result) return undefined;
    const source = row.weapon ? 'weapon-set-' + board.set + ':' + row.key : 'equipment:' + row.key;
    return result.requirements.find(entry => entry.sourceId === source);
  }

  return <section className="gear-board" aria-label="Equipment paper doll">
    <header className="gear-board-header">
      <div className="gear-board-count">
      <strong>{count}<small>/11</small></strong>
        <span>Equipped slots</span>
        <div className="gear-board-meter" aria-hidden="true">
          {board.rows.map(row => <span key={row.key} data-filled={Boolean(row.item)}/>)}
        </div>
      </div>
      <GearLocker build={build} catalog={catalog} catalogReady={catalogReady}/>
      <span className="gear-board-set"><Sword size={15} aria-hidden="true"/> Active weapon set {board.set}</span>
    </header>
    {error && <p className="gear-board-warning" role="status">Artwork source could not load. <Button variant="outline" size="sm" onClick={retry}>Retry</Button></p>}
      <div className="gear-board-stage" role="group" aria-label={`Equipped items · active weapon set ${board.set}`}>
      <div className="gear-board-portrait">
        <div className="gear-board-portrait-frame">
          {portrait ? <span className="gear-board-portrait-art" role="img"
            aria-label={portrait.name + ' class artwork'}
            style={{ backgroundImage: 'url("' + portrait.url + '")', backgroundSize: portrait.size, backgroundPosition: portrait.position }}/> :
            <div className="gear-board-portrait-fallback"><CharacterIcon size={76} aria-hidden="true"/>
              <small>{characters || error ? 'Class artwork unavailable' : 'Loading class artwork…'}</small></div>}
        </div>
        <div className="gear-board-identity">
          <span>Level {identity.level}{ascendancy ? ' · ' + className : ''}</span>
          <strong>{ascendancy || className}</strong>
        </div>
      </div>
      {board.rows.map(row => {
        const requirement = requirements(row);
        const warning = requirement && requirement.status !== 'met' ?
          requirement.status === 'unmet' ? 'Requirements unmet' : 'Requirements ' + requirement.status :
          row.item && characters && catalogReady && !requirement ? 'Requirements unavailable' : undefined;
        return <Slot key={row.key} row={row} set={board.set} inspected={current?.key === row.key}
          requirements={warning} inspectorId={inspectorId} onPick={() => onPick(row.key)}
          onInspect={() => inspect(old => old === row.key ? undefined : row.key)}/>;
      })}
    </div>
    {current?.item && <section id={inspectorId} className="gear-board-inspector" aria-labelledby={heading}>
      <header><h3 id={heading}>{current.label} details</h3><Button variant="ghost" size="sm" onClick={() => inspect(undefined)}>Close details</Button></header>
      <EquipmentCard item={current.item} source="Equipped"/>
      <div className="gear-board-inspector-actions">
        {(() => {
          const row = requirements(current);
          if (!row) return <p role="status">Requirements are unavailable from the current local calculation inputs.</p>;
          if (row.status === 'met') return <p>Item requirements met in the current calculation.</p>;
          const deficits = Object.entries(row.deficits).map(([key, value]) => key + ' short by ' + value);
          return <p role="alert">{[...row.reasons, ...deficits].join(' ') || 'Requirement status: ' + row.status}</p>;
        })()}
        <Button variant="outline" onClick={() => onPick(current.key)}>Change {current.label}</Button>
        <CaptureItem source="equipped" item={current.item}/>
      </div>
      <GearSwap key={current.key + ':' + board.set} build={build} slot={current.key} label={current.label}/>
    </section>}
  </section>;
}
