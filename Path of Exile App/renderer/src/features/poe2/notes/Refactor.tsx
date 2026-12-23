import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ScanSearch } from '@/components/ui/icons';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useLab } from '../intelligence/lab';
import type { Sources } from '../canvas/types';
import type { Note } from './types';
import { indexedBuilds, indexedCurrencies, indexedSources, kindLabel } from './picker-model';
import type { CurrencyRecord } from './picker-model';
import { convertMentions, findMentions, mentionLimit } from './refactor-model';
import type { Mention, MentionSelection } from './refactor-model';
import './refactor-style.css';

interface Props { note: Note; data: Sources; onChange: (note: Note) => void }
type Decision = { selected: boolean; choice?: string };

function initialDecision(mention: Mention): Decision {
  return { selected: mention.review === 'exact', choice: mention.choices.length === 1 ? mention.choices[0].key : undefined };
}

const descriptions: Record<Mention['review'], string> = {
  exact: 'Exact source name',
  case: 'Capitalization differs · review',
  short: 'Short name · review',
  ambiguous: 'Multiple matching sources · choose one',
};

export function Refactor({ note, data, onChange }: Props) {
  const lab = useLab();
  const [open, setOpen] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [currencies, setCurrencies] = useState<CurrencyRecord[]>([]);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetchJson<{ currencies: CurrencyRecord[] }>('/poe2/currency/catalog.json').then(value => {
      if (live) setCurrencies(Array.isArray(value.currencies) ? value.currencies : []);
    }).catch(() => {});
    return () => { live = false; };
  }, [open]);
  const sourceRows = useMemo(() => open ? [...indexedSources(data), ...indexedBuilds([...lab.entries, ...lab.checkpointEntries]), ...indexedCurrencies(currencies)] : [],
    [open, data, lab.entries, lab.checkpointEntries, currencies]);
  const scan = useMemo(() => open ? findMentions(note.body, sourceRows) : { mentions: [], truncated: false }, [open, note.body, sourceRows]);
  const selected = useMemo(() => scan.mentions.flatMap((mention): MentionSelection[] => {
    const decision = decisions[mention.key] ?? initialDecision(mention);
    const row = mention.choices.find(choice => choice.key === decision.choice);
    return decision.selected && row ? [{ mention, choice: { kind: row.kind, sourceId: row.sourceId, title: row.title } }] : [];
  }), [scan, decisions]);
  const preview = useMemo(() => {
    if (!selected.length) return { note, error: '' };
    try { return { note: convertMentions(note, selected), error: '' }; }
    catch (error) { return { note, error: error instanceof Error ? error.message : 'Unable to preview these substitutions.' }; }
  }, [note, selected]);
  const update = (mention: Mention, changes: Partial<Decision>) => {
    setDecisions(previous => ({ ...previous, [mention.key]: { ...(previous[mention.key] ?? initialDecision(mention)), ...changes } }));
    setFailure('');
  };
  const clear = () => {
    const next: Record<string, Decision> = {};
    for (const mention of scan.mentions) next[mention.key] = { ...(decisions[mention.key] ?? initialDecision(mention)), selected: false };
    setDecisions(next);
  };
  const apply = () => {
    if (!selected.length || preview.error) return;
    try {
      const converted = convertMentions(note, selected);
      onChange({ ...converted, updated: Date.now() });
      setOpen(false);
    } catch (error) { setFailure(error instanceof Error ? error.message : 'Unable to apply these substitutions.'); }
  };

  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) { setDecisions({}); setFailure(''); } }}>
    <DialogTrigger asChild><Button size="sm" variant="outline"><ScanSearch size={15} aria-hidden="true"/> Find mentions</Button></DialogTrigger>
    <DialogContent className="poe2-note-refactor-dialog">
      <DialogHeader>
        <DialogTitle>Find exact mentions</DialogTitle>
        <DialogDescription>Turn exact source names in this note into references. Review every substitution before applying.</DialogDescription>
      </DialogHeader>
      <div className="poe2-note-refactor-toolbar">
        <span role="status"><strong>{scan.mentions.length}</strong> mentions found · <strong>{selected.length}</strong> selected</span>
        <Button size="sm" variant="outline" onClick={() => setDecisions({})}>Select exact names</Button>
        <Button size="sm" variant="ghost" disabled={!selected.length} onClick={clear}>Clear selection</Button>
      </div>
      {scan.truncated && <p role="note" className="poe2-note-refactor-notice">Review the first {mentionLimit} mentions. Run Find mentions again to review more after conversion.</p>}
      {scan.mentions.length ? <div className="poe2-note-refactor-body">
        <ul className="poe2-note-refactor-matches" aria-label="Detected exact mentions">
          {scan.mentions.map(mention => {
            const decision = decisions[mention.key] ?? initialDecision(mention);
            const chosen = mention.choices.find(choice => choice.key === decision.choice);
            const before = note.body.slice(Math.max(0, mention.start - 38), mention.start);
            const after = note.body.slice(mention.end, mention.end + 38);
            return <li key={mention.key} data-review={mention.review}>
              <label className="poe2-note-refactor-choice">
                <input type="checkbox" checked={!!chosen && decision.selected} disabled={!chosen}
                  aria-label={'Convert ' + mention.text + ' at position ' + (mention.start + 1)}
                  onChange={event => update(mention, { selected: event.target.checked })}/>
                <span>
                  <strong>{mention.text}</strong><small>{descriptions[mention.review]}</small>
                </span>
              </label>
              <p className="poe2-note-refactor-context">{mention.start > 38 && '…'}{before}<mark>{mention.text}</mark>{after}{mention.end + 38 < note.body.length && '…'}</p>
              {mention.choices.length > 1 && <label className="poe2-note-refactor-resolve">Choose matching source
                <Select value={chosen?.key ?? ''} onChange={event => update(mention, { choice: event.target.value || undefined, selected: !!event.target.value })}>
                  <option value="">Select one source</option>
                  {mention.choices.map(choice => <option key={choice.key} value={choice.key}>{kindLabel[choice.kind]} · {choice.sourceId}</option>)}
                </Select>
              </label>}
              {chosen && <div className="poe2-note-refactor-source">
                <small>{kindLabel[chosen.kind]} · {chosen.sourceId}</small>
                {chosen.summary && <p>{chosen.summary}</p>}
              </div>}
            </li>;
          })}
        </ul>
        <div className="poe2-note-refactor-preview">
          <header><h3>Note after selected conversions</h3><span>{selected.length} substitutions</span></header>
          {preview.error ? <p role="alert" className="poe2-note-refactor-notice">{preview.error}</p>
            : <pre aria-label="Proposed note text">{preview.note.body}</pre>}
          <p>Code, existing links and tags are excluded. Short or ambiguous names require your selection.</p>
        </div>
      </div> : <p className="poe2-note-refactor-notice">No exact source names were found in ordinary note text.</p>}
      {failure && <p role="alert" className="poe2-note-refactor-notice">{failure}</p>}
      <footer className="poe2-note-refactor-actions">
        <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
        <Button disabled={!selected.length || !!preview.error} onClick={apply}>Convert {selected.length || ''} selected mention{selected.length === 1 ? '' : 's'}</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
