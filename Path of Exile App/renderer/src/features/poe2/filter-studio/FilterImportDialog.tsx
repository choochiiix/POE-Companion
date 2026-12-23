import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ArrowUpFromLine } from '@/components/ui/icons';
import { colors, type LootBase, type LootRule } from './model';
import { compareImportedRules, maxImportBytes, maxImportCharacters, parseFilterImport, type FilterImport } from './filter-import-model';
import './filter-import.css';

type Props = {
  bases: LootBase[];
  available: Set<string>;
  ready: boolean;
  current: LootRule[];
  level: number;
  onOpenDraft: (name: string, rules: LootRule[]) => boolean;
};

export function FilterImportDialog({ bases, available, ready, current, level, onOpenDraft }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('Imported loot filter');
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<FilterImport>();
  const [message, setMessage] = useState('');
  const [diagnosticLimit, setDiagnosticLimit] = useState(40);
  const [groupLimit, setGroupLimit] = useState(20);
  const request = useRef(0);
  const comparison = useMemo(() => preview?.complete ? compareImportedRules(current, preview.rules, bases, level) : undefined,
    [preview, current, bases, level]);

  function replaceSource(text: string) {
    if (text.length > maxImportCharacters) {
      setMessage('The text exceeds the bounded filter import size. The previous text remains available.');
      return;
    }
    setSource(text);
    setPreview(undefined);
    setMessage('');
  }

  async function load(file?: File) {
    if (!file) return;
    const operation = ++request.current;
    if (file.size > maxImportBytes) { setMessage('The selected file exceeds the bounded import size.'); return; }
    try {
      const text = await file.text();
      if (operation !== request.current) return;
      if (text.length > maxImportCharacters) { setMessage('The decoded file exceeds the bounded import size.'); return; }
      replaceSource(text);
      setName(file.name.replace(/\.filter$/i, '').trim().slice(0, 96) || 'Imported loot filter');
      setMessage('Loaded ' + file.name + '. Preview the source before opening a draft.');
    } catch { if (operation === request.current) setMessage('The local file could not be read.'); }
  }

  function inspect() {
    if (!ready) return;
    const next = parseFilterImport(source, available);
    setPreview(next);
    setDiagnosticLimit(40);
    setGroupLimit(20);
    setMessage('');
  }

  function openDraft() {
    if (!preview?.complete || !name.trim()) return;
    const rules = preview.rules.map(rule => ({ ...rule, id: crypto.randomUUID(), bases: [...rule.bases] }));
    if (onOpenDraft(name.trim(), rules)) setOpen(false);
    else setMessage('The imported draft could not be opened. Your source text and previous draft remain available.');
  }

  return <>
    <Button variant="outline" onClick={() => { setOpen(true); setMessage(''); }}>
      <ArrowUpFromLine size={15} aria-hidden="true"/>Import .filter
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!value) request.current++; setOpen(value); }}>
      <DialogContent className="loot-filter-import-dialog">
        <DialogHeader><DialogTitle>Import a .filter snippet</DialogTitle>
          <DialogDescription>Open a separate draft from the Studio’s exact-name Show subset. Every executable block must be representable.</DialogDescription></DialogHeader>
        <div className="loot-filter-import-input">
          <label>Draft name<Input maxLength={96} value={name} onChange={event => setName(event.target.value)}/></label>
          <label className="loot-filter-import-file">Open local .filter file <input type="file" accept=".filter,.txt,text/plain" onChange={event => { void load(event.target.files?.[0]); event.target.value = ''; }}/></label>
        </div>
        <label className="loot-filter-import-source">Filter text
          <textarea value={source} rows={7} placeholder={'Show\n    BaseType == "Gold Ring"\n    ItemLevel >= 70\n    SetBorderColor 95 235 175'}
            onChange={event => { request.current++; replaceSource(event.target.value); }}/>
        </label>
        <div className="loot-filter-import-preview-head">
          <small>{source.length.toLocaleString()} characters · Comments and blank lines have no rule behavior.</small>
          <Button disabled={!source.trim() || !ready} onClick={inspect}>Preview import</Button>
        </div>
        {!ready && <p role="status">Load the local item catalog before validating exact base names.</p>}
        {message && <p role="status" className="loot-filter-import-notice">{message}</p>}
        {preview && <div className="loot-filter-import-output">
          <div className="loot-filter-import-stats">
            <div><small>Source blocks</small><strong>{preview.blocks.length}</strong></div>
            <div><small>Valid Show blocks</small><strong>{preview.validBlocks}</strong></div>
            <div><small>Assembled groups</small><strong>{preview.rules.length}</strong></div>
            <div><small>Diagnostics</small><strong>{preview.diagnostics.length}</strong></div>
          </div>
          {preview.complete ? <p className="loot-filter-import-complete" role="status">Complete import. Exact Show behavior can be regenerated in the Studio’s rule order.</p>
            : <p className="loot-filter-import-notice" role="alert">Incomplete or unsupported source. No draft can be opened until all executable blocks are representable. Supported portions below are preview only.</p>}
          {!!preview.diagnostics.length && <section className="loot-filter-import-diagnostics" aria-label="Import diagnostics">
            <h3>Precise source diagnostics</h3>
            <div className="loot-filter-import-diagnostic-list">
              {preview.diagnostics.slice(0, diagnosticLimit).map((diagnostic, index) => <article key={index}>
                <header><strong>{diagnostic.kind}</strong><small>{diagnostic.block ? 'Block ' + diagnostic.block + ' · ' : ''}Line {diagnostic.line}</small></header>
                <p>{diagnostic.message}</p>
                {diagnostic.source && <code>{diagnostic.source}</code>}
              </article>)}
            </div>
            {preview.diagnostics.length > diagnosticLimit && <Button size="sm" variant="outline" onClick={() => setDiagnosticLimit(value => value + 40)}>Show more diagnostics</Button>}
          </section>}
          {!!preview.rules.length && <section className="loot-filter-import-groups" aria-label="Group preview">
            <h3>{preview.complete ? 'Imported groups' : 'Preview of valid groups'}</h3>
            <div className="loot-filter-import-group-list">
              {preview.rules.slice(0, groupLimit).map(rule => <article key={rule.id}>
                <span className="loot-filter-import-dot" style={{ background: colors.find(color => color.id === rule.border)?.css }}/>
                <div><strong>{rule.label} · {rule.bases.length} names</strong><small>Item level ≥ {rule.minLevel}</small>
                  <p>{rule.bases.slice(0, 8).join(' · ')}{rule.bases.length > 8 ? ' · +' + (rule.bases.length - 8) + ' more' : ''}</p></div>
              </article>)}
            </div>
            {preview.rules.length > groupLimit && <Button size="sm" variant="outline" onClick={() => setGroupLimit(value => value + 20)}>Show more groups</Button>}
          </section>}
          {comparison && <section className="loot-filter-import-compare" aria-label="Imported versus current draft">
            <h3>Compared with current draft · item level {level}</h3>
            <div className="loot-filter-import-stats">
              <div><small>New highlights</small><strong>{comparison.added.length}</strong></div>
              <div><small>No longer matched</small><strong>{comparison.removed.length}</strong></div>
              <div><small>Border changed</small><strong>{comparison.restyled.length}</strong></div>
              <div><small>Unchanged</small><strong>{comparison.unchanged}</strong></div>
            </div>
            {([['New highlights', comparison.added], ['No longer matched', comparison.removed], ['Border changed', comparison.restyled]] as [string, string[]][]).map(([label, matches]) =>
              matches.length ? <details key={label}><summary>{label} · {matches.length}</summary>
                <p>{matches.slice(0, 50).join(' · ')}{matches.length > 50 ? ' · +' + (matches.length - 50) + ' more' : ''}</p>
              </details> : null)}
          </section>}
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => { request.current++; setOpen(false); }}>Cancel</Button>
          <Button disabled={!preview?.complete || !name.trim() || !ready} onClick={openDraft}>Open as new draft</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
