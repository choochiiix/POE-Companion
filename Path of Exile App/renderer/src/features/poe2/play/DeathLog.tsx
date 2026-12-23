import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Archive, Plus, Pencil, Undo2 } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { addSession, archiveSession, deathPatterns, maxDeathEntries, maxDeathSessions, mechanics, recordDeath, selectSession, undoDeath, type DeathEntry, type Mechanic } from './death-log-model';
import { readDeathSnapshot, subscribeDeaths, updateDeaths } from './death-log-store';
import './death-log.css';

function localDate(timestamp: number) {
  const date = new Date(timestamp);
  const local = new Date(timestamp - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function DeathLog() {
  const lab = useLab();
  const buildName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active character';
  const { store, warning } = useSyncExternalStore(subscribeDeaths, readDeathSnapshot);
  const session = store.sessions.find(row => row.id === store.selectedId);
  const [sessionName, setSessionName] = useState('');
  const [level, setLevel] = useState('');
  const [area, setArea] = useState('');
  const [selectedMechanics, setSelectedMechanics] = useState<Mechanic[]>([]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<DeathEntry>();
  const [date, setDate] = useState('');
  const [message, setMessage] = useState('');
  const currentLevel = typeof lab.build.level === 'number' && Number.isInteger(lab.build.level) && lab.build.level >= 1 && lab.build.level <= 100
    ? lab.build.level : null;
  const inputLevel = level.trim() === '' ? editing ? null : currentLevel : Number(level);
  const validLevel = inputLevel === null || Number.isInteger(inputLevel) && inputLevel >= 1 && inputLevel <= 100;
  const localPatterns = deathPatterns(session ? [session] : []);
  const allPatterns = deathPatterns(store.sessions);
  const canLog = !!session && !session.archivedAt && (editing || session.buildId === lab.id) &&
    validLevel && (!!editing || session.entries.length < maxDeathEntries);
  function act(update: Parameters<typeof updateDeaths>[0], notice: string) {
    try { updateDeaths(update); setMessage(notice); return true; }
    catch (error) { setMessage(String(error)); return false; }
  }
  function resetEditor() { setEditing(undefined); setLevel(''); setArea(''); setSelectedMechanics([]); setNote(''); setDate(''); }
  function newSession() {
    const name = sessionName.trim() || 'Death observations · ' + new Date().toLocaleDateString();
    if (act(previous => addSession(previous, { id: crypto.randomUUID(), name, buildId: lab.id, buildName, created: Date.now() }), 'New observation session created.')) {
      resetEditor(); setSessionName('');
    }
  }
  function log() {
    if (!session || !canLog) return;
    const timestamp = editing ? date === localDate(editing.timestamp) ? editing.timestamp : new Date(date).getTime() : Date.now();
    if (!Number.isFinite(timestamp) || timestamp <= 0) { setMessage('Enter a valid observation timestamp.'); return; }
    const entry = { id: editing?.id ?? crypto.randomUUID(), timestamp, level: inputLevel,
      area: area.trim(), mechanics: selectedMechanics, note: note.trim() };
    if (act(previous => recordDeath(previous, session.id, entry, !!editing), editing ? 'Observation corrected.' : 'Death observation logged.')) resetEditor();
  }
  function edit(entry: DeathEntry) {
    setEditing(entry); setDate(localDate(entry.timestamp)); setLevel(entry.level === null ? '' : String(entry.level));
    setArea(entry.area); setSelectedMechanics(entry.mechanics); setNote(entry.note); setMessage('');
  }
  return <details className="play-death-log">
    <summary><strong>Death log</strong><span>{session ? session.entries.length + ' observations · ' + session.name : 'Optional manual observations'}</span></summary>
    <div className="death-log-body">
      <header><div><h3>Learn from recorded deaths</h3><p>Personal observations and suspected causes. No combat simulation or causal diagnosis is implied.</p></div>
        <Button variant="outline" size="sm" disabled={!store.undo} onClick={() => { if (act(undoDeath, 'Last observation edit or addition undone.')) resetEditor(); }}><Undo2 size={14}/> Undo</Button></header>
      <div className="death-log-select">
        <label>Observation session<SpringSelect value={session?.id ?? ''} onChange={event => {
          if (event.target.value && act(previous => selectSession(previous, event.target.value), 'Session selected.')) resetEditor();
        }}><option value="">Choose a session…</option>{store.sessions.map(row =>
          <option key={row.id} value={row.id}>{row.name} · {row.buildName}{row.archivedAt ? ' (archived)' : ''}</option>)}</SpringSelect></label>
        {session && <Button size="sm" variant="outline" onClick={() => {
          if (act(previous => archiveSession(previous, session.id, session.archivedAt ? undefined : Date.now()),
            session.archivedAt ? 'Session restored.' : 'Session archived; entries retained.')) resetEditor();
        }}><Archive size={14}/> {session.archivedAt ? 'Restore' : 'Archive'}</Button>}
      </div>
      <div className="death-log-select"><label>New session name<Input maxLength={160} placeholder={'Death observations · ' + new Date().toLocaleDateString()}
        value={sessionName} onChange={event => setSessionName(event.target.value)}/></label>
        <Button size="sm" variant="outline" disabled={store.sessions.length >= maxDeathSessions} onClick={newSession}><Plus size={14}/> New session</Button>
      </div>
      {session && <div className="death-log-columns">
        <section className="death-log-panel">
          <h4>{editing ? 'Correct observation' : 'Quick log'}</h4>
          <p>Session associated with {session.buildName}. {session.archivedAt ? 'Archived records are read-only.' : session.buildId !== lab.id && !editing ? 'Switch to this build or start another observation session before logging.' : 'Timestamp is recorded when you log.'}</p>
          {editing && <label>Observed time<Input type="datetime-local" value={date} onChange={event => setDate(event.target.value)}/></label>}
          <div className="death-log-fields">
            <label>Character level<Input type="number" min={1} max={100} placeholder={editing ? 'Unknown' : currentLevel === null ? 'Unknown' : String(currentLevel) + ' (active build)'}
              value={level} aria-invalid={!validLevel} onChange={event => setLevel(event.target.value)}/></label>
            <label>Area<Input value={area} maxLength={120} placeholder="Map, encounter or boss" onChange={event => setArea(event.target.value)}/></label>
          </div>
          <fieldset><legend>Suspected mechanics</legend><div className="death-log-mechanics">{mechanics.map(mechanic => <label key={mechanic} data-on={selectedMechanics.includes(mechanic)}>
            <input type="checkbox" checked={selectedMechanics.includes(mechanic)} onChange={event => setSelectedMechanics(previous =>
              event.target.checked ? [...previous, mechanic] : previous.filter(value => value !== mechanic))}/>{mechanic}
          </label>)}</div></fieldset>
          <label>Short note<textarea maxLength={500} rows={3} value={note} placeholder="What was happening just before the death?" onChange={event => setNote(event.target.value)}/></label>
          <div className="death-log-actions"><Button disabled={!canLog} onClick={log}>{editing ? 'Save correction' : 'Log death'}</Button>
            {editing && <Button variant="ghost" size="sm" onClick={resetEditor}>Cancel correction</Button>}<small>{note.length}/500</small></div>
        </section>
        <section className="death-log-panel">
          <h4>{session.name} · {session.entries.length} recorded</h4>
          <div className="death-log-patterns">{localPatterns.map(row => <div key={row.mechanic}><span>{row.mechanic}</span><strong>{row.count}</strong>
            <div aria-hidden="true"><i style={{ width: row.count / Math.max(1, session.entries.length) * 100 + '%' }}/></div></div>)}</div>
          {!localPatterns.length && <p>No suspected mechanic labels recorded.</p>}
          <div className="death-log-entries">{[...session.entries].sort((a, b) => b.timestamp - a.timestamp).map(entry => <article key={entry.id}>
            <div><small>{new Date(entry.timestamp).toLocaleString()} · Lv. {entry.level ?? '—'}</small><strong>{entry.area || 'Area unspecified'}</strong></div>
            <Button size="icon-sm" variant="ghost" disabled={!!session.archivedAt} aria-label={'Correct observation from ' + new Date(entry.timestamp).toLocaleString()} onClick={() => edit(entry)}><Pencil size={14}/></Button>
            <p>{entry.mechanics.join(' · ') || 'No suspected mechanic stated'}</p>
            {entry.note && <small>{entry.note}</small>}
          </article>)}</div>
          {!session.entries.length && <p>No death observations in this session.</p>}
        </section>
      </div>}
      <details className="death-log-history"><summary>Across sessions · {store.sessions.length} sessions · {store.sessions.reduce((sum, row) => sum + row.entries.length, 0)} observations</summary>
        <div className="death-log-columns">
          <section className="death-log-panel"><h4>Repeated suspected mechanisms</h4>
            {allPatterns.length ? <table><thead><tr><th>Label</th><th>Observations</th><th>Sessions</th></tr></thead>
              <tbody>{allPatterns.map(row => <tr key={row.mechanic}><th>{row.mechanic}</th><td>{row.count}</td><td>{row.sessions}</td></tr>)}</tbody></table> :
              <p>No labels have been recorded.</p>}
            <p>Counts reflect user-selected labels including archived sessions. A death can have several suspected causes.</p>
          </section>
          <section className="death-log-panel"><h4>Observation sessions</h4>
            {store.sessions.map(row => <button key={row.id} className="death-log-history-row" type="button" onClick={() => { if (act(previous => selectSession(previous, row.id), 'Session selected.')) resetEditor(); }}>
              <span><strong>{row.name}</strong><small>{row.buildName} · {row.archivedAt ? 'Archived' : 'Open'}</small></span><b>{row.entries.length}</b>
            </button>)}
          </section>
        </div>
      </details>
      {(message || warning) && <p role="status" className="death-log-message">{[message, warning].filter(Boolean).join(' ')}</p>}
    </div>
  </details>;
}
