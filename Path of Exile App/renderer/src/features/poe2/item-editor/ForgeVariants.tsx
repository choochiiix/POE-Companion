import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EQUIPMENT_SLOTS, availableEquipmentSlots, equipmentPatch, type Poe2EquipmentSlot } from '../character-model';
import { validateBuild } from '../platform';
import { weaponSetsFor } from '../weaponSets';
import { useLab } from '../intelligence/lab';
import { Comparison } from '../Comparison';
import { ItemCard } from '../ItemCard';
import type { ExactDraft, ItemData, StoredItemSnapshot } from './item-bridge';
import { affixPreset, forgeAffixes, forgeModes, forgeValue, forgeVariant, rollPosition, type ForgeCustom, type ForgeMode, type ForgeStat } from './forge-model';
import './forge.css';

type Props = {
  raw: ExactDraft;
  data: ItemData;
  baseline: StoredItemSnapshot;
  label: string;
  disabled?: boolean;
  onSave: (snapshot: StoredItemSnapshot, label: string, mode: 'new'|'update') => { ok: true } | { ok: false; error: string };
};

function RangePosition({ stat, value }: { stat: ForgeStat; value: number }) {
  const percent = rollPosition(stat, value);
  return <span className="forge-position">
    <strong>{value}</strong>
    {percent === null ? <small>Fixed</small> : <>
      <span className="forge-track"><span style={{ width: percent + '%' }}/></span>
      <small>{Math.round(percent)}% range</small>
    </>}
  </span>;
}

function Studio({ raw, data, baseline, label, onSave }: Props) {
  const lab = useLab();
  const [mode, choose] = useState<ForgeMode>('midpoint');
  const [custom, customize] = useState<ForgeCustom>({});
  const [labels, rename] = useState<Partial<Record<ForgeMode, string>>>({});
  const [saved, markSaved] = useState<string[]>([]);
  const [notice, report] = useState<{ text: string; error?: boolean }>();
  const [slot, chooseSlot] = useState<Poe2EquipmentSlot>();
  const [compare, openCompare] = useState(false);
  const affixes = useMemo(() => {
    try { return { rows: forgeAffixes(data, raw), error: '' }; }
    catch (error) { return { rows: [], error: String(error) }; }
  }, [data, raw]);
  function attempt(key: ForgeMode, values?: ForgeCustom) {
    try { return { snapshot: forgeVariant(data, raw, key, values), error: '' }; }
    catch (error) { return { snapshot: undefined, error: String(error) }; }
  }
  const fixed = useMemo(() => ({
    minimum: attempt('minimum'), midpoint: attempt('midpoint'), maximum: attempt('maximum'),
  }), [data, raw]);
  const bespoke = useMemo(() => attempt('custom', custom), [data, raw, custom]);
  const variants = { ...fixed, custom: bespoke };
  const selected = variants[mode];
  const currentMode = forgeModes.find(entry => entry.key === mode)!;
  const baseName = label.trim() || String(baseline.item.name);
  const suffix = ' · ' + currentMode.label;
  const defaultLabel = baseName.slice(0, 120 - suffix.length) + suffix;
  const name = labels[mode] ?? defaultLabel;
  const signature = selected.snapshot && JSON.stringify([selected.snapshot.raw, name.trim()]);
  const alreadySaved = signature ? saved.includes(signature) : false;
  const editableCount = affixes.rows.reduce((sum, row) =>
    sum + (row.locked ? 0 : row.stats.filter(stat => stat.min !== stat.max).length), 0);
  const set = weaponSetsFor(lab.build).find(set => set === lab.build.weaponSet) ?? 1;
  const base = data.catalog.bases.find(base => base.id === raw.baseId);
  const available = new Set(availableEquipmentSlots(lab.build));
  const slots = EQUIPMENT_SLOTS.filter(option => available.has(option.key) &&
    (base?.allowedSlots.includes(option.key) || option.key === 'ring-three' &&
      base?.allowedSlots.some(slot => slot === 'ring-one' || slot === 'ring-two')));
  const destination = slots.find(option => option.key === slot) ?? slots[0];
  const pair = useMemo(() => {
    if (!compare || !destination || !selected.snapshot) return;
    try {
      const before = validateBuild({ ...lab.build, weaponSet: set,
        ...equipmentPatch(lab.build, destination.key, set, baseline.item) });
      const after = validateBuild({ ...lab.build, weaponSet: set,
        ...equipmentPatch(lab.build, destination.key, set, selected.snapshot.item) });
      return { before, after, error: '' };
    } catch (error) { return { error: String(error) }; }
  }, [compare, destination, set, lab.build, baseline, selected.snapshot]);

  function save() {
    if (!selected.snapshot || !name.trim() || !signature || alreadySaved) return;
    const result = onSave(selected.snapshot, name.trim(), 'new');
    if (result.ok) {
      markSaved(old => [...old, signature]);
      report({ text: 'Saved independent Vault copy “' + name.trim() + '”.' });
    } else report({ text: result.error, error: true });
  }

  return <section className="forge-studio" aria-label="Forge variants studio">
    <div className="forge-summary">
      <div><strong>{String(baseline.item.baseType)}</strong><small>{raw.modifiers.length} explicit affixes · {raw.implicitRolls?.length ?? 0} implicits</small></div>
      <div><strong>{editableCount}</strong><small>Variable source stats</small></div>
      <div><strong>{raw.quality}%</strong><small>{raw.qualityType || 'Quality'} · {raw.sockets.length} sockets</small></div>
    </div>
    <p>Source positions use the pinned numeric bounds. Midpoint rounds down to an integer. Joint roll feasibility remains unverified for multi-stat combinations.</p>
    {affixes.error && <p role="alert">{affixes.error}</p>}
    {!affixes.rows.length && <p>Choose affixes or a base with implicit rolls to explore ranges.</p>}
    {affixes.rows.length > 0 && <div className="forge-table-scroll" tabIndex={0} aria-label="Affix source ranges and variant values">
      <table className="forge-table">
        <thead><tr><th>Affix / source stat</th><th>Range</th><th>Draft</th><th>Min</th><th>Mid</th><th>Max</th><th>Custom roll</th></tr></thead>
        {affixes.rows.map(row => <tbody key={row.key}>
          <tr className="forge-affix-heading"><th colSpan={7} scope="rowgroup">
            <div className="forge-affix-line"><span><small>{row.type}{row.locked ? ' · ' + row.locked : ''}</small><strong>{row.label}</strong></span>
              {!row.locked && row.stats.some(stat => stat.min !== stat.max) && <div className="forge-affix-presets">
                {(['current', 'minimum', 'midpoint', 'maximum'] as const).map(preset => <Button key={preset}
                  size="sm" variant="ghost" aria-label={'Set ' + row.label + ' custom rolls to ' + preset}
                  onClick={() => { customize(old => ({ ...old, ...affixPreset(row, preset) })); choose('custom'); }}>
                  {preset === 'current' ? 'Keep' : preset === 'minimum' ? 'Min' : preset === 'midpoint' ? 'Mid' : 'Max'}
                </Button>)}
              </div>}
            </div>
          </th></tr>
          {row.stats.map(stat => {
            const locked = Boolean(row.locked) || stat.min === stat.max;
            const value = custom[stat.key] ?? String(stat.current);
            let invalid = false;
            let numeric = stat.current;
            try { numeric = forgeValue(stat, 'custom', locked, custom); } catch { invalid = true; }
            return <tr key={stat.key}>
              <th scope="row"><small>{stat.id}</small></th>
              <td>{stat.min === stat.max ? stat.min : stat.min + '–' + stat.max}</td>
              <td><RangePosition stat={stat} value={stat.current}/></td>
              <td>{forgeValue(stat, 'minimum', locked)}</td>
              <td>{forgeValue(stat, 'midpoint', locked)}</td>
              <td>{forgeValue(stat, 'maximum', locked)}</td>
              <td>{locked ? <small>{stat.current} · {row.locked ? 'Locked' : 'Fixed'}</small> :
                <label className="forge-custom">
                  <Input type="number" aria-label={row.label + ' custom ' + stat.id}
                    min={stat.min} max={stat.max} value={value} aria-invalid={invalid}
                    onChange={e => { customize(old => ({ ...old, [stat.key]: e.target.value })); choose('custom'); }}/>
                  {invalid ? <small role="alert">Integer {stat.min}–{stat.max}</small> : <small>{Math.round(rollPosition(stat, numeric) ?? 0)}% range</small>}
                </label>}
              </td>
            </tr>;
          })}
        </tbody>)}
      </table>
    </div>}
    {!editableCount && <p>No editable variable rolls on this draft.</p>}
    {editableCount > 0 && <div className="forge-tools">
      <Button variant="outline" size="sm" onClick={() => { customize({}); choose('custom'); }}>Reset custom rolls</Button>
      <span>All other item fields come from the original design.</span>
    </div>}
    <div className="forge-tabs" role="group" aria-label="Inspect forge variant">
      {forgeModes.map(entry => <Button key={entry.key} variant={entry.key === mode ? 'default' : 'outline'}
        aria-pressed={entry.key === mode} onClick={() => { choose(entry.key); report(undefined); }}>
        {entry.label}{variants[entry.key].error ? ' · review' : ''}
      </Button>)}
    </div>

    <div className="forge-cards">
      <section className="forge-card"><h3>Original draft</h3><ItemCard data={data} snapshot={baseline}/></section>
      <section className="forge-card" data-selected="true">
        <h3>{currentMode.label} variant</h3>
        {selected.snapshot ? <>
          <ItemCard data={data} snapshot={selected.snapshot}/>
          {JSON.stringify(selected.snapshot.raw) === JSON.stringify(baseline.raw) && <p>Matches the original rolls.</p>}
          <div className="forge-save">
            <label>Variant Vault label<Input maxLength={120} value={name}
              onChange={e => rename(old => ({ ...old, [mode]: e.target.value }))}/></label>
            <Button disabled={!name.trim() || alreadySaved} onClick={save}>{alreadySaved ? 'Saved variant' : 'Save variant as new'}</Button>
          </div>
        </> : <p role="alert">{selected.error}</p>}
      </section>
    </div>

    <div className="forge-tools">
      {destination && <label>Comparison slot · set {set}<SpringSelect aria-label="Forge comparison slot" value={destination.key}
        onChange={e => chooseSlot(e.target.value as Poe2EquipmentSlot)}>
        {slots.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </SpringSelect></label>}
      <Button variant="outline" disabled={!selected.snapshot || !destination}
        aria-expanded={compare} onClick={() => openCompare(open => !open)}>
        {compare ? 'Hide build comparison' : 'Compare draft with variant'}
      </Button>
    </div>
    {compare && pair?.before && pair.after && <Comparison before={pair.before} after={pair.after}/>}
    {compare && pair?.error && <p role="alert">{pair.error}</p>}
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
  </section>;
}

export function ForgeVariants(props: Props) {
  const [open, set] = useState(false);
  return <>
    <Button variant="outline" disabled={props.disabled} onClick={() => set(true)}>Forge variants</Button>
    <Dialog open={open} onOpenChange={set}>
      <DialogContent className="experiment-dialog forge-dialog">
        <DialogTitle>Forge variants</DialogTitle>
        <DialogDescription>Explore numeric roll scenarios on the current affixes. Preview independent copies, compare their effects in the active build, and save named versions to the Item Vault.</DialogDescription>
        {open && <Studio {...props}/>}
      </DialogContent>
    </Dialog>
  </>;
}
