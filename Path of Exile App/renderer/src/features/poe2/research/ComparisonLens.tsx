import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { recordSourceLabel, type SourceInfo } from '../theory-data';
import { compareFields, compareGlossary, compareSourceLines, fieldLabel, fieldText, type ComparisonRecord } from './comparison-model';
import { ResearchText } from './ResearchText';
import type { ResearchRecord } from './research-model';

type Entry = ComparisonRecord & { icon?: string | null; sourceRefs: SourceInfo[] };
type Props = {
  entries: Entry[];
  resolve: (label: string) => ResearchRecord | undefined;
  onRead: (id: string) => void;
  onUnpin: (id: string) => void;
  destination: (id: string) => string | undefined;
  onDestination: (id: string) => void;
};

export function ComparisonLens({ entries, resolve, onRead, onUnpin, destination, onDestination }: Props) {
  const [leftId, setLeftId] = useState(entries[0]?.id);
  const [rightId, setRightId] = useState(entries[1]?.id);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const left = entries.find(entry => entry.id === leftId) ?? entries[0];
  const right = entries.find(entry => entry.id === rightId && entry.id !== left?.id)
    ?? entries.find(entry => entry.id !== left?.id);
  const lines = useMemo(() => left && right ? compareSourceLines(left, right) : undefined, [left, right]);
  const glossary = useMemo(() => left && right ? compareGlossary(left, right, resolve) : undefined, [left, right, resolve]);
  const fields = useMemo(() => left && right ? compareFields(left, right) : [], [left, right]);
  if (!left || !right || !lines || !glossary) return null;
  const changed = fields.filter(field => !field.same).length;

  function renderEntry(entry: Entry, side: 'left' | 'right', other: Entry) {
    const target = destination(entry.id);
    return <article className="poe2-compare-identity">
      <SpringSelect aria-label={'Compare ' + side + ' reference'} value={entry.id}
        onChange={event => (side === 'left' ? setLeftId : setRightId)(event.target.value)}>
        {entries.map(option => <option key={option.id} value={option.id} disabled={option.id === other.id}>{option.name}</option>)}
      </SpringSelect>
      <div className="poe2-compare-title">
        {['skill','support','base','unique'].includes(entry.kind) && <Artwork name={entry.name} src={entry.icon}
          kind={entry.kind === 'skill' || entry.kind === 'support' ? entry.kind : 'item'} />}
        <div><h3>{entry.name}</h3><small>{entry.category}</small></div>
      </div>
      <small className="poe2-compare-source" title={String(entry.sourceRefs[0]?.revision ?? '')}>{recordSourceLabel(entry.sourceRefs[0])}</small>
      <div className="poe2-compare-actions">
        <Button variant="outline" size="sm" onClick={() => onRead(entry.id)}>Read reference</Button>
        {target && <Button variant="outline" size="sm" onClick={() => onDestination(entry.id)}>{target}</Button>}
        <Button variant="ghost" size="sm" onClick={() => onUnpin(entry.id)} aria-label={'Unpin ' + entry.name}>Unpin</Button>
      </div>
    </article>;
  }

  function textList(items: string[]) {
    return items.length ? <ul className="poe2-compare-lines">{items.map(line =>
      <li key={line}><ResearchText text={line} resolve={resolve} onOpen={onRead}/></li>)}</ul>
      : <p className="poe2-compare-empty">No lines in this group.</p>;
  }

  function termList(items: ResearchRecord[]) {
    return items.length ? <div className="poe2-compare-term-list">{items.map(term =>
      <Button variant="outline" size="sm" key={term.id} onClick={() => onRead(term.id)}>{term.name}</Button>)}</div>
      : <p className="poe2-compare-empty">No glossary links.</p>;
  }

  return <div className="poe2-comparison-lens" aria-label="Comparison lens">
    <div className="poe2-compare-identities">{renderEntry(left, 'left', right)}{renderEntry(right, 'right', left)}</div>
    <div className="poe2-compare-summary">
      <span><b>{lines.shared.length}</b> shared source lines</span>
      <span><b>{changed}</b> differing source fields</span>
      <span><b>{glossary.shared.length}</b> shared glossary links</span>
    </div>

    <details className="poe2-compendium-source-details poe2-compare-section" open>
      <summary>Effects and source text</summary>
      <p>Displayed source lines are matched by text. Gem examples use the first available stat level, static lines and quality text.</p>
      <div className="poe2-compare-columns">
        <div><h4>Only {left.name} <small>{lines.left.length}</small></h4>{textList(lines.left)}</div>
        <div><h4>Only {right.name} <small>{lines.right.length}</small></h4>{textList(lines.right)}</div>
      </div>
      {lines.shared.length > 0 && <details className="poe2-compendium-source-details"><summary>Shared source lines ({lines.shared.length})</summary>{textList(lines.shared)}</details>}
    </details>

    <details className="poe2-compendium-source-details poe2-compare-section" open>
      <summary>Glossary links</summary>
      <div className="poe2-compare-glossary">
        <div><h4>Only {left.name} <small>{glossary.left.length}</small></h4>{termList(glossary.left)}</div>
        <div className="poe2-compare-shared"><h4>Shared <small>{glossary.shared.length}</small></h4>{termList(glossary.shared)}</div>
        <div><h4>Only {right.name} <small>{glossary.right.length}</small></h4>{termList(glossary.right)}</div>
      </div>
    </details>

    <details className="poe2-compendium-source-details poe2-compare-section" open>
      <summary>Requirements and source fields ({changed} differences)</summary>
      <label className="poe2-compare-field-toggle"><input type="checkbox" checked={differencesOnly} onChange={event => setDifferencesOnly(event.target.checked)} /> Differences only</label>
      <div className="poe2-compare-table-wrap">
        <table className="poe2-compare-table">
          <thead><tr><th scope="col">Source field</th><th scope="col">{left.name}</th><th scope="col">{right.name}</th></tr></thead>
          <tbody>{fields.filter(field => !differencesOnly || !field.same).map(field => <tr key={field.key} data-different={!field.same}>
            <th scope="row">{fieldLabel(field.key)}<small>{field.same ? 'Shared' : 'Different'}</small></th>
            <td>{fieldText(field.left)}</td><td>{fieldText(field.right)}</td>
          </tr>)}</tbody>
        </table>
        {differencesOnly && !changed && <p className="poe2-compare-empty">No differing source fields.</p>}
      </div>
    </details>
  </div>;
}
