import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { CharacterIcon } from '@/components/ui/icons';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Props } from './platform';
import { weaponSetsFor } from './weaponSets';
import Calculations from './Calculations';
import {
  equipmentItems,
  equipmentPatch,
  EQUIPMENT_SLOTS,
  getEquippedItem,
  isRecord,
  itemEligibleForSlot,
  itemStableId,
  localArtworkPath,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2CharacterData,
  type Poe2EquipmentSlot,
  type Poe2ItemRecord,
} from './character-model';
import './character.css';

type ItemLibraryData = { bases?: unknown[]; uniques?: unknown[] };

function isCharacterData(value: unknown): value is Poe2CharacterData {
  return isRecord(value) && value.game === 'poe2' && Array.isArray(value.classes) &&
    value.classes.every(row => isRecord(row) && typeof row.name === 'string' &&
      typeof row.treeIndex === 'number' && Array.isArray(row.ascendancies));
}

function isItemLibrary(value: unknown): value is ItemLibraryData {
  return isRecord(value) && Array.isArray(value.bases) && Array.isArray(value.uniques);
}

function itemName(item: Poe2ItemRecord): string {
  return typeof item.name === 'string' ? item.name :
    typeof item.baseType === 'string' ? item.baseType : 'Unnamed item';
}

function itemDetails(item: Poe2ItemRecord): string {
  const pieces = [item.rarity, item.baseType, item.itemClass]
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  return [...new Set(pieces)].join(' · ');
}

function itemStatLines(item: Poe2ItemRecord | null): string[] {
  if (!item) return [];
  const lines = [
    ...(Array.isArray(item.properties) ? item.properties : []),
    ...(Array.isArray(item.implicit) ? item.implicit : []),
    ...(Array.isArray(item.explicit) ? item.explicit : []),
  ].map(value => typeof value === 'string' ? value :
    isRecord(value) && typeof value.text === 'string' ? value.text : '')
    .map(value => value.trim()).filter(Boolean);
  return [...new Set(lines)].slice(0, 3);
}

function startingAttributes(characterClass: Poe2CharacterClass | undefined): Array<[string, number]> {
  const stats = characterClass?.baseStats;
  if (!stats) return [];
  return ['strength', 'dexterity', 'intelligence'].flatMap(key => {
    const value = stats[key];
    return typeof value === 'number' && Number.isFinite(value)
      ? [[key, value] as [string, number]]
      : [];
  });
}

function requirementLevel(item: Poe2ItemRecord): number {
  const requirements = isRecord(item.requirements) ? item.requirements : {};
  return typeof requirements.level === 'number' && Number.isFinite(requirements.level)
    ? Math.max(0, requirements.level)
    : 0;
}

function attributeValue(build: Record<string, unknown>, key: string): number | null {
  const attributes = isRecord(build.attributes) ? build.attributes : null;
  const raw = attributes?.[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (isRecord(raw) && typeof raw.value === 'number' && Number.isFinite(raw.value)) return raw.value;
  return null;
}

function unmetItemRequirements(
  item: Poe2ItemRecord,
  build: Record<string, unknown>,
  level: number,
): string[] {
  const requirements = isRecord(item.requirements) ? item.requirements : {};
  const unmet: string[] = [];
  if (typeof requirements.level === 'number' && requirements.level > level) {
    unmet.push(`Requires level ${requirements.level}`);
  }
  for (const key of ['strength', 'dexterity', 'intelligence']) {
    const required = requirements[key];
    const current = attributeValue(build, key);
    if (typeof required === 'number' && current !== null && required > current) {
      unmet.push(`Requires ${required} ${key.slice(0, 3)}`);
    }
  }
  return unmet;
}

function localItemArt(item: Poe2ItemRecord): string | null {
  return localArtworkPath(item.iconUrl ?? item.icon ?? item.image ?? item.art);
}

export default function Character({ build, patch, active }: Props) {
  const [characterData, setCharacterData] = useState<Poe2CharacterData | null>(null);
  const [catalog, setCatalog] = useState<Poe2ItemRecord[]>([]);
  const [loadState, setLoadState] = useState({ character: 'loading', items: 'loading' });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<Poe2EquipmentSlot | null>(null);
  const [itemQuery, setItemQuery] = useState('');
  const [levelDraft, setLevelDraft] = useState<string>();

  useEffect(() => {
    if (!active) return;
    let current = true;
    setLoadState({ character: 'loading', items: 'loading' });

    fetchJson<unknown>('/poe2/character/classes.json').then(value => {
      if (!current) return;
      if (!isCharacterData(value)) throw new Error('The local Character snapshot has an invalid schema.');
      setCharacterData(value);
      setLoadState(previous => ({ ...previous, character: '' }));
    }).catch(error => {
      if (!current) return;
      setLoadState(previous => ({ ...previous, character: String(error?.message ?? error) }));
    });

    fetchJson<unknown>('/poe2/items/items.json').then(value => {
      if (!current) return;
      if (!isItemLibrary(value)) throw new Error('The local item catalog has an invalid schema.');
      setCatalog(equipmentItems(value));
      setLoadState(previous => ({ ...previous, items: '' }));
    }).catch(error => {
      if (!current) return;
      setLoadState(previous => ({ ...previous, items: String(error?.message ?? error) }));
    });

    return () => { current = false; };
  }, [active, loadAttempt]);

  useEffect(() => {
    if (!active) {
      setSelectedSlot(null);
      setItemQuery('');
      setLevelDraft(undefined);
    }
  }, [active]);

  const classes = characterData?.classes ?? [];
  const identity = useMemo(() => {
    const normalized = normalizeCharacterIdentity(build, classes);
    const available = weaponSetsFor(build as Props['build']);
    return available.includes(normalized.weaponSet) ? normalized : { ...normalized, weaponSet: 1 as const };
  }, [build, classes]);
  const currentClass = classes.find(row => row.name === identity.className);
  const ascendancies = currentClass?.ascendancies ?? [];
  const portraitUrl = localArtworkPath(currentClass?.portraitUrl);
  const startingStats = startingAttributes(currentClass);
  const sourceClassName = typeof build.className === 'string' ? build.className : '';
  const sourceAscendancy = typeof build.ascendancy === 'string' ? build.ascendancy : '';
  const validClass = classes.find(row => row.name === sourceClassName);
  const identityNeedsReview = Boolean(characterData) && Boolean(
    (sourceClassName && !validClass) ||
    (sourceAscendancy && !validClass?.ascendancies.some(row => row.name === sourceAscendancy)) ||
    (build.weaponSet === 3 && !weaponSetsFor(build as Props['build']).includes(3)) ||
    (build.level !== undefined && identity.level !== build.level),
  );

  const eligibleItems = useMemo(() => selectedSlot
    ? catalog.filter(item => itemEligibleForSlot(item, selectedSlot))
    : [], [catalog, selectedSlot]);
  const filteredItems = useMemo(() => {
    const query = itemQuery.trim().toLocaleLowerCase();
    const results = query
      ? eligibleItems.filter(item => [itemName(item), item.baseType, item.itemClass,
        item.family, ...(Array.isArray(item.tags) ? item.tags : [])]
        .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(query)))
      : eligibleItems;
    return results.slice(0, 80);
  }, [eligibleItems, itemQuery]);

  function changeClass(className: string) {
    if (!classes.some(row => row.name === className)) return;
    if (active) patch({ ...identity, className, ascendancy: '' });
  }

  function changeLevel(value: string) {
    setLevelDraft(value);
    if (!value.trim()) return;
    const level = Number(value);
    if (active && Number.isInteger(level) && level >= 1 && level <= 100) patch({ ...identity, level });
  }

  function finishLevelEdit() {
    const level = Number(levelDraft);
    if (levelDraft && Number.isInteger(level) && level >= 1 && level <= 100) {
      if (active) patch({ ...identity, level });
    }
    setLevelDraft(undefined);
  }

  function chooseEquipment(item: Poe2ItemRecord | null) {
    if (!selectedSlot || !active) return;
    patch(equipmentPatch(build, selectedSlot, identity.weaponSet, item));
    setSelectedSlot(null);
    setItemQuery('');
  }

  return (
    <section className="poe2-character" hidden={!active} aria-label="PoE 2 Character">
      <header className="poe2-character-heading">
        <div>
          <p className="poe2-character-kicker">PATH OF EXILE 2 · {characterData?.patch ?? '1.0.0 Hotfix 9'}</p>
          <h1>Character</h1>
        </div>
      </header>

      {loadState.character && loadState.character !== 'loading' && (
        <div className="poe2-character-alert" role="alert">
          <span>Character data is unavailable: {loadState.character}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setLoadAttempt(value => value + 1)}>
            Retry
          </Button>
        </div>
      )}

      <div className="poe2-character-top">
        <Panel title="Character identity">
          <div className="poe2-character-identity">
            <div
              className={`poe2-character-portrait${portraitUrl ? ' has-portrait' : ''}`}
              role="img"
              aria-label={`${identity.className} portrait`}
              style={portraitUrl ? {
                backgroundImage: `url("${portraitUrl}")`,
                backgroundSize: '200% 200%',
                backgroundPosition: '0% 0%',
              } : undefined}
            >
              {!portraitUrl && <><CharacterIcon size={28} aria-hidden="true" /><span>Portrait unavailable</span></>}
            </div>
            <div className="poe2-character-fields">
            <label>
                <span>Class</span>
                <SpringSelect
                  aria-label="PoE 2 character class"
                  value={identity.className}
                  disabled={!classes.length}
                  onChange={event => changeClass(event.target.value)}
                >
                  {classes.map(row => <option key={row.name} value={row.name}>{row.name}</option>)}
                </SpringSelect>
              </label>
              <label>
                <span>Ascendancy</span>
                <SpringSelect
                  aria-label="PoE 2 character ascendancy"
                  value={identity.ascendancy}
                  disabled={!currentClass || !ascendancies.length}
                  onChange={event => { if (active) patch({ ...identity, ascendancy: event.target.value }); }}
                >
                  <option value="">Not selected</option>
                  {ascendancies.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}
                </SpringSelect>
              </label>
              <label>
                <span>Level</span>
                <Input
                  aria-label="Character level"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={levelDraft ?? identity.level}
                  onChange={event => changeLevel(event.target.value)}
                  onBlur={finishLevelEdit}
                />
              </label>
            </div>
            {currentClass?.description && <details className="poe2-character-description"><summary>Class story</summary>{currentClass.description}</details>}
            {startingStats.length > 0 && (
              <dl className="poe2-character-base-stats" aria-label="Starting attributes">
                {startingStats.map(([stat, value]) => (
                  <div key={stat}><dt>{stat}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
          </div>
          {identityNeedsReview && (
            <div className="poe2-character-review" role="status">
              <span>The saved character values do not match the selectable class or weapon-set rules.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { if (active) patch(identity); }}>
                Apply {identity.className} profile
              </Button>
            </div>
          )}
        </Panel>

        <Panel title="Weapon sets">
          <div className="poe2-weapon-set-list" role="group" aria-label="Active weapon set">
            {([1, 2, 3] as const).map(set => (
              <Button
                key={set}
                type="button"
                variant={identity.weaponSet === set ? 'default' : 'outline'}
                aria-pressed={identity.weaponSet === set}
                disabled={!weaponSetsFor(build as Props['build']).includes(set)}
                onClick={() => { if (active) patch({ ...identity, weaponSet: set }); }}
              >
                Set {set}
              </Button>
            ))}
          </div>
          <div className="poe2-weapon-summary">
            {(['main-hand', 'off-hand'] as const).map(slot => {
              const item = getEquippedItem(build, slot, identity.weaponSet);
              return (
                <div key={slot} className="poe2-weapon-summary-slot">
                  <span>{slot === 'main-hand' ? 'Main hand' : 'Off hand'}</span>
                  <strong>{item ? itemName(item) : 'Empty'}</strong>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel title="Equipment">
        {loadState.items && loadState.items !== 'loading' && (
          <div className="poe2-character-inline-error" role="status">
            <span>The item list did not load. Existing equipment is still shown. {loadState.items}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setLoadAttempt(value => value + 1)}>
              Retry
            </Button>
          </div>
        )}
        <div className="poe2-equipment-grid">
          {EQUIPMENT_SLOTS.map(slot => {
            const item = getEquippedItem(build, slot.key, identity.weaponSet);
            const currentId = itemStableId(item);
            const art = item ? localItemArt(item) : null;
            return (
              <article className="poe2-equipment-slot" data-empty={!item} key={slot.key}>
                <div className="poe2-equipment-slot-heading">
                  <span>{slot.label}</span>
                  {slot.weapon && <small>Set {identity.weaponSet}</small>}
                </div>
                <div className="poe2-equipped-item">
                  {art && <img src={art} alt="" loading="lazy" />}
                  <div>
                    <strong>{item ? itemName(item) : 'Empty'}</strong>
                    {item && itemDetails(item) && <small>{itemDetails(item)}</small>}
                    {itemStatLines(item).map((line, index) => (
                      <small className="poe2-item-stat" key={`${index}:${line}`}>{line}</small>
                    ))}
                    {item && !itemEligibleForSlot(item, slot.key) && (
                      <small className="poe2-item-warning">This item does not match this slot's source eligibility.</small>
                    )}
                    {item && unmetItemRequirements(item, build, identity.level).map(reason => (
                      <small className="poe2-item-warning" key={reason}>{reason}</small>
                    ))}
                  </div>
                </div>
                <div className="poe2-equipment-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!catalog.length}
                    onClick={() => { setSelectedSlot(slot.key); setItemQuery(''); }}
                  >
                    {item ? 'Change item' : 'Choose item'}
                  </Button>
                  {item && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${slot.label}`}
                      onClick={() => { if (active) patch(equipmentPatch(build, slot.key, identity.weaponSet, null)); }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                {currentId && <details className="poe2-item-id"><summary>Item details</summary><span>{currentId}</span></details>}
              </article>
            );
          })}
        </div>
      </Panel>

      {characterData?.excludedClasses && characterData.excludedClasses.length > 0 && (
        <p className="poe2-character-source-note">
          Unreleased class records are excluded from selection: {characterData.excludedClasses.map(row => row.name).join(', ')}.
        </p>
      )}

      <Calculations build={build} patch={patch} active={active} />

      <Dialog open={active && selectedSlot !== null} onOpenChange={open => { if (!open) setSelectedSlot(null); }}>
        <DialogContent variant="workspace" className="poe2-character-picker">
          <DialogHeader>
            <DialogTitle>Choose {EQUIPMENT_SLOTS.find(row => row.key === selectedSlot)?.label ?? 'equipment'}</DialogTitle>
            <DialogDescription>
              Results are filtered by the source-derived eligible slots for this PoE 2 item.
            </DialogDescription>
          </DialogHeader>
          <label className="poe2-item-search">
            <span>Search items</span>
            <Input
              type="search"
              value={itemQuery}
              onChange={event => setItemQuery(event.target.value)}
              placeholder="Name, base or item class"
              autoFocus
            />
          </label>
          <div className="poe2-item-results" aria-label="Eligible items">
            {filteredItems.map(item => {
              const id = itemStableId(item);
              const requiredLevel = requirementLevel(item);
              const requirementWarnings = unmetItemRequirements(item, build, identity.level);
              const requirementsUnmet = requirementWarnings.length > 0;
              const art = localItemArt(item);
              const equipped = selectedSlot ? getEquippedItem(build, selectedSlot, identity.weaponSet) : null;
              const statLines = itemStatLines(item);
              const equippedLines = itemStatLines(equipped);
              return (
                <button
                  type="button"
                  className="poe2-item-result"
                  key={id}
                  disabled={!id || requirementsUnmet}
                  title={requirementWarnings.join(', ')}
                  onClick={() => chooseEquipment(item)}
                >
                  {art ? <img src={art} alt="" loading="lazy" /> : <span className="poe2-item-result-mark" aria-hidden="true">◇</span>}
                  <span className="poe2-item-result-copy">
                    <strong>{itemName(item)}</strong>
                    <small>{itemDetails(item)}{requiredLevel ? ` · Requires level ${requiredLevel}` : ''}</small>
                    {statLines.map((line, index) => <small className="poe2-item-stat" key={`${index}:${line}`}>{line}</small>)}
                  </span>
                  <span className="poe2-item-result-action">
                    {requirementsUnmet ? 'Requirements unmet' : equipped?.id === item.id ? 'Equipped' : 'Equip'}
                    {equipped && itemStableId(equipped) !== itemStableId(item) && equippedLines.length > 0 && (
                      <small className="poe2-item-delta" title={equippedLines.join(' · ')}>
                        Equipped: {equippedLines[0]}{equippedLines.length > 1 ? ` (+${equippedLines.length - 1})` : ''}
                      </small>
                    )}
                  </span>
                </button>
              );
            })}
            {filteredItems.length === 0 && (
              <p className="poe2-item-empty">
                {eligibleItems.length ? 'No items match this search.' : 'No source items are eligible for this slot.'}
              </p>
            )}
            {eligibleItems.length > filteredItems.length && (
              <p className="poe2-item-result-limit">Showing {filteredItems.length} results. Add a search term to narrow the list.</p>
            )}
          </div>
          <DialogFooter>
            <span>{eligibleItems.length} eligible catalog items</span>
            <Button type="button" variant="outline" onClick={() => setSelectedSlot(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
