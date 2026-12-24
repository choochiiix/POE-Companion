import { Fragment, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { useCalculationData, fmt } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { characterPortrait, isRecord, type Poe2CharacterData } from '../character-model';
import type { SkillsSnapshot } from '../skills-types';
import type { Poe2TreeData } from '../tree-types';
import { Artwork } from '../Artwork';
import { compareColumns, gearChanges, itemLabel, skillChanges, treeChanges } from './comparison-board-model';
import { describeValue, exactAffixes, exactGemChanges, exactRequirements, type FieldChange } from './comparison-board-detail';
import { comparisonMarkdown } from './comparison-board-report';
import './comparison-board.css';

const sections = ['Offence', 'Resources', 'Defences', 'Resistances'];
function shortName(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : 'Unknown';
}
function text(value: unknown) {
  return typeof value === 'string' ? value : JSON.stringify(value) ?? 'Unset';
}

function Fields({ rows }: { rows: readonly FieldChange[] }) {
  if (!rows.length) return <p className="comparison-board-note">No recorded differences.</p>;
  return <div className="comparison-board-field-scroll"><table className="comparison-board-fields">
    <thead><tr><th>Field</th><th>Baseline</th><th>Compared build</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.label}><th>{row.label}</th><td>{describeValue(row.before)}</td><td>{describeValue(row.after)}</td></tr>)}</tbody>
  </table></div>;
}

export function ComparisonBoard() {
  const lab = useLab();
  const sources = useMemo(() => [...lab.entries, ...lab.checkpointEntries], [lab.entries, lab.checkpointEntries]);
  const [selected, setSelected] = useState(() => [lab.id, ...sources.filter(row => row.id !== lab.id).slice(0, 1).map(row => row.id)]);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [inputChangesOnly, setInputChangesOnly] = useState(true);
  const ids = selected.filter(id => sources.some(row => row.id === id));
  const chosen = useMemo(() => {
    const live = selected.flatMap(id => sources.filter(row => row.id === id));
    return live.length ? live : sources.filter(row => row.id === lab.id).slice(0, 1);
  }, [selected, sources, lab.id]);
  const { data, error } = useCalculationData(chosen.length > 1);
  const valid = Number.isFinite(lab.encounter.penalty) && lab.encounter.penalty >= -200 && lab.encounter.penalty <= 0 &&
    Number.isFinite(lab.encounter.enemy) && Math.abs(lab.encounter.enemy) <= 100;
  const comparison = useMemo(() => data && chosen.length > 1 && valid ? compareColumns(chosen, data, lab.encounter) : undefined,
    [chosen, data, valid, lab.encounter]);
  const rows = comparison?.rows.filter(row => !onlyChanges || row.cells.some(cell => cell.difference && cell.difference.delta !== 0));
  const gems = (data?.skills as SkillsSnapshot | undefined)?.gems ?? [];
  const classes = (data?.characters as Poe2CharacterData | undefined)?.classes ?? [];
  const nodes = (data?.tree as Poe2TreeData | undefined)?.nodes ?? {};
  const nodeName = (id: string) => nodes[id]?.name ? nodes[id].name + ' · ' + id : id;
  const skillName = (group: Record<string, unknown> | undefined) => group ?
    gems.find(gem => gem.id === group.skillId)?.name ?? shortName(group.name ?? group.skillId) : 'None';
  function skillLine(group: Record<string, unknown> | undefined) {
    if (!group) return <span>None</span>;
    const gem = gems.find(row => row.id === group.skillId);
    const metadata = isRecord(group.supportMetadata) ? group.supportMetadata : {};
    const supports = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
    return <div className="comparison-board-skill">
      <Artwork kind="skill" name={skillName(group)} src={gem?.icon}/>
      <div><strong>{skillName(group)}</strong><small>Lv. {text(group.level)} · Quality {text(group.quality)} · Set {text(group.weaponSet)}</small>
        <p>{supports.map(id => (gems.find(row => row.id === id)?.name ?? id) +
          (isRecord(metadata[id]) && metadata[id].enabled === false ? ' (disabled)' : '')).join(', ') || 'No supports'}</p></div>
    </div>;
  }
  function downloadReport() {
    const markdown = comparisonMarkdown(chosen, comparison, { ...lab.encounter, patch: data?.patch }, inputChangesOnly, onlyChanges);
    const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'poe-companion-comparison.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="comparison-board" aria-label="Build comparison board">
    <header><div><h2>Comparison board</h2><p>Inspect up to four builds against a chosen baseline.</p></div>
      <span>{chosen.length}/4 builds</span>{chosen.length >= 2 && <Button variant="outline" size="sm" onClick={downloadReport}>Download Markdown report</Button>}</header>
    <div className="comparison-board-add">
      <label>Add variant or checkpoint<SpringSelect value="" disabled={chosen.length >= 4 || sources.length <= chosen.length} onChange={event => {
        if (event.target.value && chosen.length < 4) setSelected([...chosen.map(row => row.id), event.target.value]);
      }}><option value="">Choose a build…</option>{sources.filter(row => !chosen.some(item => item.id === row.id)).map(row =>
        <option key={row.id} value={row.id}>{row.name}{row.id.startsWith('checkpoint:') ? ' (checkpoint)' : ''}</option>)}</SpringSelect></label>
      <label className="comparison-board-differences"><input type="checkbox" checked={onlyChanges} onChange={event => setOnlyChanges(event.target.checked)}/> Verified metric differences only</label>
    </div>
    <div className="comparison-board-builds">
      {chosen.map((entry, index) => {
        const source = classes.find(row => row.name === entry.build.className);
        const portrait = characterPortrait(source, typeof entry.build.ascendancy === 'string' ? entry.build.ascendancy : '');
        const evaluation = comparison?.columns[index]?.evaluation;
        return <article key={entry.id} className={index === 0 ? 'comparison-board-baseline' : ''}>
          {portrait && <span className="comparison-board-portrait" aria-hidden="true" style={{
            backgroundImage: 'url("' + portrait.url + '")', backgroundSize: portrait.size, backgroundPosition: portrait.position,
          }}/>}
          <div className="comparison-board-card-title"><small>{index === 0 ? 'Baseline' : 'Build ' + (index + 1)} · {entry.id === 'working' ? 'Working' : entry.id.startsWith('checkpoint:') ? 'Checkpoint' : 'Variant'}</small>
            <strong>{entry.name}</strong><span>{shortName(entry.build.ascendancy || entry.build.className)} · Lv. {text(entry.build.level)}</span>
            <span>Weapon set {String(evaluation?.input.weaponSet ?? entry.build.weaponSet ?? 1)} · {evaluation?.result.offence?.skillName ?? 'No modeled skill'}</span>
          </div>
          {evaluation && <small>{Object.values(evaluation.legality).filter(status => status !== 'verified').length} legality domains unresolved or failed · {evaluation.result.diagnostics.length} diagnostics</small>}
          {comparison?.columns[index]?.error && <small role="status">Calculation unavailable: {comparison.columns[index].error}</small>}
          <div className="comparison-board-actions">
            {index > 0 && <Button size="sm" variant="outline" onClick={() => setSelected([entry.id, ...chosen.filter(row => row.id !== entry.id).map(row => row.id)])}>Set baseline</Button>}
            {chosen.length > 1 && <Button size="sm" variant="ghost" onClick={() => setSelected(ids.filter(id => id !== entry.id))}>Remove</Button>}
          </div>
        </article>;
      })}
    </div>
    {chosen.length < 2 ? <div className="comparison-board-empty"><h3>Start with a second build</h3><p>Create a named variant with the Studio Remix tool or save a checkpoint on a variant. Then add it to this board to inspect its differences.</p>
      <span>{sources.length === 1 ? 'Your current working character is ready as the first baseline.' : 'Choose a variant or checkpoint above.'}</span></div> : <>
      <p className="comparison-board-note">Campaign penalty {lab.encounter.penalty}% · enemy resistance {lab.encounter.enemy}% · pinned independent engine. Provisional values remain visible, and changes appear only when the comparison gate verifies both values and context.</p>
      {!comparison ? <p role="status">{error || (!valid ? 'Enter valid encounter settings.' : 'Loading pinned calculation data…')}</p> : <>
        <div className="comparison-board-table-scroll" tabIndex={0} aria-label="Scrollable metric comparison">
          <table className="comparison-board-table">
            <thead><tr><th scope="col">Metric</th>{chosen.map((entry, index) => <th scope="col" key={entry.id}>{entry.name}{index === 0 && <small>Baseline</small>}</th>)}</tr></thead>
            <tbody>{sections.map(section => {
              const subset = rows?.filter(row => row.metric.group === section) ?? [];
              return subset.length > 0 && <Fragment key={section}>
                <tr className="comparison-board-group"><th colSpan={chosen.length + 1}>{section}</th></tr>
                {subset.map(({ metric, cells }) => <tr key={metric.id}><th scope="row">{metric.name}</th>
                  {cells.map((cell, index) => <td key={chosen[index].id}>
                    <strong>{fmt(cell.value)}{cell.value !== null && (metric.percent ? '%' : metric.suffix ?? '')}</strong>
                    <small className={cell.value !== null && cell.verified ? 'comparison-board-verified' : 'comparison-board-provisional'}>{cell.value === null ? 'Unavailable' : cell.verified ? 'Verified' : 'Provisional'}</small>
                    {index > 0 && (cell.difference ? <span className="comparison-board-delta">
                      {(cell.difference.delta > 0 ? '+' : '') + fmt(cell.difference.delta)}{metric.percent ? ' pp' : metric.suffix ?? ''}
                      {cell.difference.delta === 0 && ' · no change'}</span> : <details className="comparison-board-blocked">
                      <summary>Δ blocked</summary>{cell.reasons.map(reason => <p key={reason}>{reason}</p>)}
                    </details>)}
                  </td>)}
                </tr>)}
              </Fragment>;
            })}</tbody>
          </table>
        </div>
        {rows?.length === 0 && <p role="status">No verified metric differences in this selection.</p>}
      </>}
      <div className="comparison-board-inspection">
        <div className="comparison-board-inspection-heading"><h3>Inspect direct build changes</h3>
          <label><input type="checkbox" checked={inputChangesOnly} onChange={event => setInputChangesOnly(event.target.checked)}/> Input differences only</label>
        </div>
        <p className="comparison-board-note">The following saved differences are direct input changes. They do not establish a mechanical gain.</p>
        {chosen.slice(1).map((entry, comparedIndex) => {
          const before = chosen[0].build, after = entry.build;
          const gear = gearChanges(before, after), skills = skillChanges(before, after), tree = treeChanges(before, after);
          return <details key={entry.id} className="comparison-board-inspector">
            <summary>{entry.name} <small>{gear.length} gear slots · {skills.length} skill groups · +{tree.added.length}/−{tree.removed.length} passives · {tree.changed.length} selections</small></summary>
            <div>
              <h4>Gear</h4>
              {gear.length === 0 ? <p>No active gear changes.</p> : gear.map(change => <details key={change.slot}>
                <summary>{change.slot} · {itemLabel(change.before)} → {itemLabel(change.after)}</summary>
                <p className="comparison-board-note">Changed fields: {change.changedFields.join(', ') || 'Item presence'}</p>
                <div className="comparison-board-affixes">
                  {exactAffixes(change.before, change.after, inputChangesOnly).map((row, index) => <details key={index}>
                    <summary><span className={'comparison-board-affix-' + row.status.toLowerCase()}>{row.status}</span> <small>{row.affix.field}</small> {row.affix.text}</summary>
                    <p>{describeValue(row.affix.source)}</p>
                  </details>)}
                  {exactAffixes(change.before, change.after, inputChangesOnly).length === 0 && <p>No recorded affix differences.</p>}
                </div>
                {(() => {
                  const requirements = exactRequirements(change.before, change.after, comparison?.columns[0]?.evaluation,
                    comparison?.columns[comparedIndex + 1]?.evaluation, change.slotKey, inputChangesOnly);
                  return <><h5>Saved requirements</h5><Fields rows={requirements.saved}/>
                    <h5>Engine-resolved requirements</h5><Fields rows={requirements.modeled}/></>;
                })()}
              </details>)}
              <h4>Skills</h4>
              {skills.length === 0 ? <p>No skill group changes.</p> : skills.map(change => <details key={change.id}>
                <summary>{skillName(change.before)} → {skillName(change.after)} <small>{change.id}</small></summary>
                <div className="comparison-board-diff-pair"><div>{skillLine(change.before)}</div><div>{skillLine(change.after)}</div></div>
                {(() => {
                  const details = exactGemChanges(change.before, change.after, inputChangesOnly);
                  return <><h5>Gem fields</h5><Fields rows={details.fields}/>
                    <h5>Linked supports</h5>{details.links.length ? details.links.map(link => <details key={link.id} className="comparison-board-gem-link">
                      <summary><span className={'comparison-board-affix-' + link.status.toLowerCase()}>{link.status}</span> {gems.find(gem => gem.id === link.id)?.name ?? link.id}</summary>
                      <Fields rows={link.fields}/>
                    </details>) : <p>No recorded support differences.</p>}</>;
                })()}
              </details>)}
              <h4>Passive tree</h4>
              {tree.added.length === 0 && tree.removed.length === 0 && tree.changed.length === 0 ? <p>No allocated node or recorded selection changes.</p> :
                <div className="comparison-board-diff-pair">
                  <div><strong>Added · {tree.added.length}</strong>{tree.added.map(id => <p key={id}>+ {nodeName(id)}</p>)}</div>
                  <div><strong>Removed · {tree.removed.length}</strong>{tree.removed.map(id => <p key={id}>− {nodeName(id)}</p>)}</div>
                </div>}
              {tree.changed.map(change => <p key={change.id + change.field}>{nodeName(change.id)} · {change.field} · {text(change.before)} → {text(change.after)}</p>)}
            </div>
          </details>;
        })}
      </div>
    </>}
  </section>;
}
