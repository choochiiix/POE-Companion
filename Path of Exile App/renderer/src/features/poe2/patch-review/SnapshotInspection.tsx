import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Poe2CalculationData } from '../calculations-adapter';
import { useLab } from '../intelligence/lab';
import { InteractionChecks } from '../discovery/InteractionChecks';
import { poe2Patch, poe2SnapshotVersion } from '../platform';
import { reviewSnapshot } from './import-review';

export function SnapshotInspection({ raw, name, data, onClose }: {
  raw: string; name: string; data: Poe2CalculationData; onClose: () => void;
}) {
  const lab = useLab();
  const [consent, confirm] = useState(false);
  const [error, fail] = useState('');
  const result = useMemo(() => {
    try { return reviewSnapshot(raw, data); }
    catch (reason) { return { error: String(reason) }; }
  }, [raw, data]);
  if ('error' in result) return <p role="alert">{result.error}</p>;
  const { envelope, copy, missing, impacts } = result;
  function original() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    link.download = 'original-build.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <section className="decision-match" aria-label="Inspect original snapshot">
    <h3>Snapshot mismatch · read only</h3>
    <p>{envelope.patch} · {envelope.snapshotVersion} → {poe2Patch} · {poe2SnapshotVersion}</p>
    <p>{String(envelope.build.className ?? 'Unspecified class')} · Level {String(envelope.build.level ?? 'unknown')}</p>
    <Button variant="outline" onClick={original}>Export original file</Button>
    <details><summary>Inspect original build</summary><pre>{JSON.stringify(envelope.build, null, 2)}</pre></details>
    <h4>Change preview</h4>
    <p>A copy would use the installed rules with the same allocations, skill and item IDs. Rules outside the reviewed patch notes remain unconfirmed.</p>
    {impacts.map(({ change, unresolved }) => <p key={change.id}>
      <strong>{unresolved ? 'Topology change · unresolved mapping' : 'Changed ' + change.kind}</strong> · {change.summary}</p>)}
    {missing.map(id => <p key={id}>Missing ID · {id}</p>)}
    <InteractionChecks build={envelope.build} buildId={lab.id}/>
    {copy ? <>
      <label><input type="checkbox" checked={consent} onChange={event => confirm(event.target.checked)}/>
        I reviewed these changes and want a separate copy using the installed data.</label>
      <Button disabled={!consent} onClick={() => {
        try { if (lab.create((name + ' · ' + poe2Patch).slice(0, 200), copy)) onClose(); }
        catch (reason) { fail(String(reason)); }
      }}>Create reviewed copy</Button>
    </> : <p>Resolve the missing IDs or allocation mappings in the source before creating a copy.</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
