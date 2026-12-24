import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { itemImplicits } from '../../../../../crafting-engine/poe2/belt.ts';
import { affixLimit, modifierFamily } from '../../../../../crafting-engine/poe2/engine.ts';
import { displayModText, resolveDraft, type ExactDraft, type ItemData } from './item-bridge';
import { forgeAffixes, rollPosition } from './forge-model';
import { draftDiff, type DraftLine } from './draft-lab-model';
import './draft-lab.css';

function draftLines(data: ItemData, raw: ExactDraft): DraftLine[] {
  const { item, engine } = resolveDraft(data, raw);
  const implicits = itemImplicits(item);
  return [
    ...(raw.implicitRolls ?? []).map((roll, index) => ({
      id: roll.id, side: 'implicit',
      text: displayModText({ ...implicits[index], name: null }, roll.values), values: roll.values,
    })),
    ...raw.modifiers.map(roll => {
      const mod = engine.byId.get(roll.id)!;
      return { id: roll.id, side: mod.affixType, family: modifierFamily(engine, mod),
        text: displayModText(mod, roll.values), values: roll.values };
    }),
  ];
}

type Props = {
  data: ItemData;
  raw: ExactDraft;
  baseline?: ExactDraft;
  onBaseline: () => void;
  onRestore: () => void;
};

export function DraftComparison({ data, raw, baseline, onBaseline, onRestore }: Props) {
  const model = useMemo(() => {
    const { engine, item } = resolveDraft(data, raw);
    const affixes = forgeAffixes(data, raw);
    const variable = affixes.flatMap(affix => affix.stats.filter(stat => stat.min !== stat.max)
      .map(stat => ({ stat, affix })));
    const prefix = raw.modifiers.filter(roll => engine.byId.get(roll.id)?.affixType === 'prefix').length;
    const suffix = raw.modifiers.filter(roll => engine.byId.get(roll.id)?.affixType === 'suffix').length;
    const editable = variable.filter(row => !row.affix.locked);
    const endpoints = editable.filter(({ stat }) => rollPosition(stat, stat.current) === 0 || rollPosition(stat, stat.current) === 100).length;
    return {
      prefix, suffix, prefixCap: affixLimit(item, 'prefix'), suffixCap: affixLimit(item, 'suffix'),
      variables: variable.length, editable: editable.length, endpoints,
      changes: baseline ? draftDiff(draftLines(data, baseline), draftLines(data, raw)) : [],
    };
  }, [data, raw, baseline]);
  const different = baseline && JSON.stringify(baseline) !== JSON.stringify(raw);
  return <section className="item-box draft-lab" aria-label="Draft budget and modifier comparison">
    <header><h3>Draft budget</h3><small>Exact source and ordinary affix limits</small></header>
    <div className="draft-lab-budget">
      <div><small>Prefixes</small><strong>{model.prefix}/{model.prefixCap}</strong><div className="draft-lab-track"><span style={{ width: (model.prefixCap ? model.prefix / model.prefixCap * 100 : 0) + '%' }}/></div></div>
      <div><small>Suffixes</small><strong>{model.suffix}/{model.suffixCap}</strong><div className="draft-lab-track"><span style={{ width: (model.suffixCap ? model.suffix / model.suffixCap * 100 : 0) + '%' }}/></div></div>
      <div><small>Variable stats</small><strong>{model.editable}/{model.variables}</strong><small>Editable / all</small></div>
      <div><small>At endpoint</small><strong>{model.endpoints}/{model.editable}</strong><small>Numeric low or high</small></div>
    </div>
    <div className="item-actions">
      <Button size="sm" variant="outline" onClick={onBaseline}>Set comparison baseline</Button>
      <Button size="sm" variant="ghost" disabled={!different} onClick={onRestore}>Restore baseline</Button>
    </div>
    {baseline && <div className="draft-lab-diff">
      <header><h4>Changes from baseline</h4><small>{model.changes.length} modifier changes</small></header>
      {(baseline.itemLevel !== raw.itemLevel || baseline.quality !== raw.quality || baseline.qualityType !== raw.qualityType ||
        JSON.stringify(baseline.sockets) !== JSON.stringify(raw.sockets) || baseline.fracturedId !== raw.fracturedId) &&
        <p className="draft-lab-muted">Draft settings changed · ilvl {baseline.itemLevel} → {raw.itemLevel} · quality {baseline.quality}% → {raw.quality}% · sockets {baseline.sockets.length} → {raw.sockets.length}</p>}
      {!model.changes.length && <p className="draft-lab-muted">No modifier changes.</p>}
      {model.changes.map((change, index) => <article key={index} className="draft-lab-diff-row" data-change={change.status}>
        <strong>{change.status}</strong>
        <div><small>Before</small><span>{change.before?.text ?? '—'}</span></div>
        <div><small>After</small><span>{change.after?.text ?? '—'}</span></div>
        {change.status === 'Roll change' && change.before && change.after && <ul>{Object.keys(change.after.values).filter(key => change.before?.values[key] !== change.after?.values[key]).map(key => <li key={key}>{key} · {change.before?.values[key]} → {change.after?.values[key]}</li>)}</ul>}
      </article>)}
    </div>}
  </section>;
}
