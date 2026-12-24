import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Copy, ArrowDownToLine, BookMarked, RotateCcw } from '@/components/ui/icons';
import { readSave } from '@/adapters/storage';
import { useLab } from '../intelligence/lab';
import { readLiveNotebook, writeLiveNotebook } from '../notes/bridge';
import { addReference } from '../notes/indexing';
import { maxBody, maxNotes, maxTitle, type Note } from '../notes/types';
import { clockElapsed, readClockSnapshot, subscribeClock } from './run-clock-store';
import { formatClock, formatDelta } from './run-clock-model';
import { readLiveSessionDesk } from './SessionBoard';
import { validateLoot } from './loot-tally-model';
import { debriefReport, debriefStats, type DebriefSections } from './debrief-model';
import { readDeathSnapshot, subscribeDeaths } from './death-log-store';
import { deathPatterns } from './death-log-model';
import './debrief-style.css';

const lootKey = 'poe-companion:play-loot-tally:v1';
const sectionLabels: Record<keyof DebriefSections, string> = {
  clock: 'Run clock & split comparison', tasks: 'Build checklist', taskDetails: 'Task details',
  notes: 'Current desk notes', loot: 'Selected loot tally', deaths: 'Selected death observations',
};
const defaults: DebriefSections = { clock: true, tasks: true, taskDetails: false, notes: false, loot: true, deaths: false };
const cleanTitle = (text: string) => text.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();

export function Debrief() {
  const lab = useLab();
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active character';
  const { store: clock, warning: clockWarning } = useSyncExternalStore(subscribeClock, readClockSnapshot);
  const [tick, setTick] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [sections, setSections] = useState(defaults);
  const { store: deathStore, warning: deathWarning } = useSyncExternalStore(subscribeDeaths, readDeathSnapshot);
  const [deathSessionId, setDeathSessionId] = useState(deathStore.selectedId);
  const deathSession = deathStore.sessions.find(session => session.id === deathSessionId);
  const [markdown, setMarkdown] = useState(true);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (clock.run.status !== 'running') return;
    const timer = window.setInterval(() => setTick(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [clock.run.status]);
  // Read the same validated session-only/persisted sources on revisit and
  // refresh. A clock tick also updates an explicitly pinned live debrief.
  void tick; void refresh;
  const { desk, warning: deskWarning } = readLiveSessionDesk(lab.id);
  const save = readSave(lootKey, validateLoot);
  const loot = save.sessions.find(session => session.id === save.selectedId);
  const elapsed = clockElapsed(clock.run);
  const stats = debriefStats(clock, desk, loot);
  const inputs = { buildName, clock, elapsed, desk, loot, deathSession, generated: Date.now() };
  const report = debriefReport(inputs, sections, markdown);
  const noteReport = debriefReport(inputs, sections, true);
  const any = sections.clock || sections.tasks || sections.notes || sections.loot || sections.deaths;
  async function copy() {
    try { await navigator.clipboard.writeText(report); setNotice('Report copied.'); }
    catch { setPreview(true); setNotice('Clipboard access unavailable. Select the report text to copy.'); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([report], { type: markdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'poe-companion-debrief.' + (markdown ? 'md' : 'txt');
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Report downloaded.');
  }
  function saveToNotes() {
    try {
      const notebook = readLiveNotebook();
      if (notebook.notes.length >= maxNotes) throw Error('The Notes workspace has reached its note limit.');
      const now = Date.now();
      const note: Note = { id: crypto.randomUUID(), title: ('Play debrief · ' + cleanTitle(buildName)).slice(0, maxTitle),
        body: 'Active build: ', links: [], created: now, updated: now, starred: false, buildId: lab.id };
      const linked = addReference(note, { kind: 'build', sourceId: lab.id, title: cleanTitle(buildName) || 'Active character' },
        note.body.length, note.body.length).note;
      const next = { ...linked, body: linked.body + '\n\n' + noteReport };
      if (next.body.length > maxBody) throw Error('The selected report exceeds the Notes body limit. Exclude a section or task details.');
      const warning = writeLiveNotebook({ notes: [...notebook.notes, next], activeId: next.id });
      const retained = readLiveNotebook().notes.some(row => row.id === next.id);
      setNotice(retained ? 'Debrief saved to Notes.' + (warning ? ' ' + warning : '') : warning || 'Debrief could not be saved.');
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
  }

  return <section className="play-debrief" aria-label="Play session debrief">
    <header className="debrief-header"><div><h2>Session debrief</h2><p>{buildName} · Review your current recorded progress.</p></div>
      <Button size="sm" variant="outline" onClick={() => { setRefresh(value => value + 1); setNotice('Live records refreshed.'); }}><RotateCcw size={14}/> Refresh</Button></header>
    <div className="debrief-scorecards">
      <article><small>Run clock · {clock.run.status}</small><strong>{formatClock(elapsed, false)}</strong>
        <div className="debrief-progress"><i style={{ width: stats.completed.length / Math.max(1, stats.rows.length) * 100 + '%' }}/></div>
        <span>{stats.completed.length}/{stats.rows.length} splits recorded</span>
        {stats.latest?.delta !== undefined && <b className={stats.latest.delta <= 0 ? 'debrief-positive' : 'debrief-negative'}>{formatDelta(stats.latest.delta)} at last split vs run reference</b>}
      </article>
      <article><small>Active build checklist</small><strong>{stats.done.length}<em> / {stats.done.length + stats.open.length}</em></strong>
        <div className="debrief-progress"><i style={{ width: stats.done.length / Math.max(1, stats.done.length + stats.open.length) * 100 + '%' }}/></div>
        <span>{stats.open.length} remaining goals</span></article>
      <article><small>Selected loot tally</small><strong>{stats.tally.length}<em> currencies</em></strong>
        <span>{loot?.name ?? 'No active loot session'}</span>
        <span>{loot?.league || 'Unscoped'} · raw counts</span></article>
    </div>
    <p className="debrief-context">Timing, build checklist, selected loot tally and observations are independent records. No task or loot attribution to this timed run or causal diagnosis is implied.</p>
    {(clockWarning || deskWarning) && <p className="debrief-warning" role="status">{[clockWarning, deskWarning].filter(Boolean).join(' ')}</p>}
    <div className="debrief-grid">
      <section className="debrief-panel debrief-clock">
        <header><h3>Split review</h3><small>Run reference · {stats.reference ? formatClock(stats.reference.time) : 'None'}</small></header>
        <p className="debrief-context">Current saved route PB {stats.personalBest ? formatClock(stats.personalBest.time) : 'not recorded'}. Split deltas use the fixed reference captured when this run began.</p>
        <div className="debrief-table-wrap"><table>
          <thead><tr><th>Checkpoint</th><th>Segment</th><th>Cumulative</th><th>Δ vs ref.</th></tr></thead>
          <tbody>{stats.rows.map((row, index) => <tr key={index} className={row.time === undefined ? 'debrief-pending' : ''}>
            <th>{row.label}</th><td>{row.segment === undefined ? '—' : formatClock(row.segment)}</td>
            <td>{row.time === undefined ? 'Pending' : formatClock(row.time)}</td>
            <td className={row.delta === undefined ? '' : row.delta <= 0 ? 'debrief-positive' : 'debrief-negative'}>
              {row.delta === undefined ? '—' : formatDelta(row.delta)}{row.best !== undefined && <small>Ref. {formatClock(row.best)}</small>}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="debrief-panel">
        <header><h3>Remaining goals</h3><small>{stats.open.length} open</small></header>
        {stats.open.length ? <ul className="debrief-goals">{stats.open.map(task => <li key={task.id}>
          <span aria-hidden="true"/><div><strong>{task.title}</strong>{task.detail && <small>{task.detail}</small>}</div>
        </li>)}</ul> : <p className="debrief-context">{desk?.tasks.length ? 'All recorded checklist items are complete.' : 'No goals recorded for this active build.'}</p>}
        {stats.done.length > 0 && <details><summary>{stats.done.length} completed checklist items</summary><ul>{stats.done.map(task => <li key={task.id}>{task.title}</li>)}</ul></details>}
      </section>
      <section className="debrief-panel debrief-loot">
        <header><h3>Loot tally</h3><small>{loot?.name ?? 'No active session'}</small></header>
        {loot && <p className="debrief-context">{loot.league || 'Unscoped'} · Accounting currency {loot.quote || 'unspecified'} · no market valuation included</p>}
        {stats.tally.length ? <div className="debrief-table-wrap"><table><thead><tr><th>Currency</th><th>Gained</th><th>Spent</th><th>Net</th></tr></thead>
          <tbody>{stats.tally.map(row => <tr key={row.id}><th>{row.name}</th><td>{row.gained}</td><td>{row.spent}</td>
            <td className={row.gained >= row.spent ? 'debrief-positive' : 'debrief-negative'}>{row.gained - row.spent}</td></tr>)}</tbody></table></div> :
          <p className="debrief-context">No recorded currency changes.</p>}
      </section>
      <section className="debrief-panel debrief-report">
        <header><h3>Create report</h3><small>Local export</small></header>
        <fieldset><legend>Include sections</legend>
          {(Object.keys(sectionLabels) as (keyof DebriefSections)[]).map(key => <label key={key}>
            <input type="checkbox" checked={sections[key]} disabled={key === 'taskDetails' && !sections.tasks}
              onChange={event => setSections(previous => ({ ...previous, [key]: event.target.checked }))}/>{sectionLabels[key]}
          </label>)}
        </fieldset>
        {sections.deaths && <div className="debrief-death-selection">
          <label>Death observation session<SpringSelect value={deathSessionId} onChange={event => setDeathSessionId(event.target.value)}>
            <option value="">No session selected</option>{deathStore.sessions.map(session => <option key={session.id} value={session.id}>
              {session.name} · {session.buildName}{session.archivedAt ? ' (archived)' : ''}
            </option>)}
          </SpringSelect></label>
          {deathSession && <details><summary>{deathSession.entries.length} manual observations · {deathSession.buildName}</summary>
            <ul>{deathPatterns([deathSession]).map(row => <li key={row.mechanic}>{row.mechanic} · {row.count}</li>)}</ul>
            <p className="debrief-context">The full selected session observations are included in the report. These are suspected causes recorded by the player.</p></details>}
          {deathWarning && <p role="status" className="debrief-warning">{deathWarning}</p>}
        </div>}
        <div className="debrief-format" aria-label="Report format">
          <button type="button" aria-pressed={markdown} onClick={() => setMarkdown(true)}>Markdown</button>
          <button type="button" aria-pressed={!markdown} onClick={() => setMarkdown(false)}>Plain text</button>
        </div>
        <div className="debrief-buttons">
          <Button size="sm" variant="outline" disabled={!any} onClick={copy}><Copy size={14}/> Copy</Button>
          <Button size="sm" variant="outline" disabled={!any} onClick={download}><ArrowDownToLine size={14}/> Download</Button>
          <Button size="sm" disabled={!any || noteReport.length > maxBody - 220} onClick={saveToNotes}><BookMarked size={14}/> Save to Notes</Button>
        </div>
        <p className="debrief-context">Notes receives Markdown with a linked reference to this exact active build.</p>
        {noteReport.length > maxBody - 220 && <p className="debrief-warning">Report may exceed the Notes limit. Exclude optional sections or task details.</p>}
        <details open={preview} onToggle={event => setPreview(event.currentTarget.open)}><summary>Preview report</summary>
          <textarea aria-label="Report preview" readOnly value={report} onFocus={event => event.currentTarget.select()} rows={7}/></details>
        {notice && <p role="status" className="debrief-notice">{notice}</p>}
      </section>
    </div>
  </section>;
}
