import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SnapshotInspection } from './patch-review/SnapshotInspection';
import { inspectBuildEnvelope, poe2SnapshotVersion, poe2Patch, exportBuild, importBuild, type Build } from './platform';
import { useLab } from './intelligence/lab';
import { ForeignTransfer, revealTransferResult } from './ForeignTransfer';
import { ImportReview } from './interop/ImportReview';
import { useCalculationData } from './Comparison';
import { InteractionChecks } from './discovery/InteractionChecks';
import { PatchReview } from './patch-review/PatchReview';
import './character.css';

export function BuildTransfer() {
  const { build, replace, create, id, entries } = useLab();
  const current = JSON.stringify([id, build]);
  const currentName = entries.find(entry => entry.id === id)?.name ?? 'Working Character';
  const [revision, track] = useState('');
  const request = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [original, inspect] = useState('');
  const [candidate, setCandidate] = useState<Build>();
  const [message, setMessage] = useState('');
  const [candidateName, setCandidateName] = useState('Imported build');
  const { data } = useCalculationData(Boolean(candidate || original));

  function download() {
    try {
      const file = new Blob([exportBuild(build, 'poe2')], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'poe2-build-1.0.0.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  async function preview(file: File) {
    const token = ++request.current;
    setCandidate(undefined);
    inspect('');
    setMessage('');
    try {
      if (file.size > 1048576) throw new Error('Choose a build file up to 1 MiB.');
      const raw = await file.text();
      if (token !== request.current) return;
      const source = inspectBuildEnvelope(raw);
      if (source.patch !== poe2Patch || source.snapshotVersion !== poe2SnapshotVersion) {
        inspect(raw);
        setCandidateName(file.name.replace(/\.json$/i, '').slice(0, 120) || 'Imported build');
        return;
      }
      const next = importBuild(raw, 'poe2');
      if (token === request.current) {
        track(current);
        setCandidate(next);
        setCandidateName(file.name.replace(/\.json$/i, '').slice(0, 120) || 'Imported build');
      }
    } catch (error) {
      if (token === request.current) setMessage((error as Error).message);
    }
  }

  return (
    <section className="settings-card poe2-build-transfer" aria-labelledby="poe2-transfer-heading">
      <header className="poe2-transfer-heading">
        <div>
          <h2 id="poe2-transfer-heading">Build transfer</h2>
          <p>PoE2 · {poe2Patch}</p>
        </div>
        <span className="poe2-transfer-active">Active · {currentName}</span>
      </header>
      <div className="settings-actions poe2-transfer-actions">
        <Button variant="outline" onClick={download}>Export build JSON</Button>
        <Button variant="outline" onClick={() => input.current?.click()}>Import build JSON</Button>
        <input type="file" hidden ref={input} accept=".json,application/json" aria-label="Choose a PoE2 build JSON file" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void preview(file);
        }}/>
      </div>
      {message && <p className="poe2-transfer-message" role="status" aria-live="polite">{message}</p>}
      {candidate && (
        <section className="poe2-transfer-review" aria-label="Imported build review" ref={revealTransferResult} tabIndex={-1}>
          <header>
            <div><h3>Review import</h3><p>Choose how to save this build.</p></div>
            <label>Variant name<Input value={candidateName} maxLength={120} onChange={event => setCandidateName(event.target.value)} /></label>
          </header>
          <ImportReview candidate={candidate} current={build} name={candidateName} source="Native" data={data}/>
          {revision !== current && <p className="poe2-transfer-stale" role="status">The active build changed. Choose the file again before replacing it.</p>}
          <div className="settings-actions">
            <Button variant="ghost" onClick={() => { request.current++; setCandidate(undefined); setMessage(''); }}>Cancel import</Button>
            <Button variant="outline" onClick={() => {
              try {
                if (!create(candidateName, candidate)) { setMessage('Unable to save the imported variant.'); return; }
                setMessage('Imported build created as a separate variant.');
                setCandidate(undefined);
              } catch (error) { setMessage(String(error)); }
            }}>Create separate variant</Button>
            <InteractionChecks build={candidate} buildId={id}/>
            <Button disabled={revision !== current} onClick={() => {
              try { replace(candidate); setMessage('PoE2 build imported.'); }
              catch (error) { setMessage(String(error)); return; }
              setCandidate(undefined);
            }}>Replace active build</Button>
          </div>
        </section>
      )}
      {original && (data ? <SnapshotInspection key={request.current} raw={original} name={candidateName} data={data}
        onClose={() => { inspect(''); setMessage('Reviewed copy created. Original file retained.'); }}/> :
        <p role="status">Loading installed IDs for read-only review…</p>)}
      <ForeignTransfer/>
      <PatchReview build={build} buildId={id} />
      <details className="poe2-transfer-sources">
        <summary>Source versions and credits</summary>
        <small>GGG tree 1.0.0 · RePoE 1.0.0.2.8 · PoB Community v0.26.0. Game data and artwork © Grinding Gear Games. This app is unaffiliated with Grinding Gear Games.</small>
      </details>
      <p className="poe2-transfer-session-note">Crafting history stays in memory and clears on reload.</p>
    </section>
  );
}
