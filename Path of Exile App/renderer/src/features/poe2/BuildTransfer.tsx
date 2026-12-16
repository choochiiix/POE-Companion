import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { poe2Patch, exportBuild, importBuild, replaceBuild, useBuild, type Build } from './platform';

export function BuildTransfer() {
  const { build } = useBuild();
  const input = useRef<HTMLInputElement>(null);
  const [candidate, setCandidate] = useState<Build>();
  const [message, setMessage] = useState('');

  function download() {
    try {
      const file = new Blob([exportBuild(build, 'poe2')], {type: 'application/json'});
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
    setCandidate(undefined);
    setMessage('');
    try {
      if (file.size > 1048576) throw new Error('Choose a build file up to 1 MiB.');
      const next = importBuild(await file.text(), 'poe2');
      setCandidate(next);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  return (
    <section className="settings-card workspace-glass" aria-labelledby="poe2-transfer-heading">
      <h2 id="poe2-transfer-heading">PoE2 build · {poe2Patch}</h2>
      <small>Save your character, equipment, skill groups and tree. Crafting history lasts until reload.</small>
      <div className="settings-actions">
        <Button variant="outline" onClick={download}>Export build</Button>
        <Button variant="outline" onClick={() => input.current?.click()}>Import build</Button>
        <input type="file" hidden ref={input} accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void preview(file);
        }}/>
      </div>
      {candidate && (
        <>
          <p role="status">
            {String(candidate.className || 'Unconfigured character')} · Level {String(candidate.level ?? 1)}
            {' · '}{Array.isArray(candidate.poe2Skills) ? candidate.poe2Skills.length : 0} skill groups.
            {' '}Replace your current PoE2 build with this file?
          </p>
          <div className="settings-actions">
            <Button variant="outline" onClick={() => setCandidate(undefined)}>Cancel import</Button>
            <Button onClick={() => {
              setMessage(replaceBuild(candidate, 'poe2') || 'PoE2 build imported.');
              setCandidate(undefined);
            }}>Replace PoE2 build</Button>
          </div>
        </>
      )}
      <small>GGG tree 1.0.0 · RePoE 1.0.0.2.8 · PoB Community v0.26.0. Game data and artwork © Grinding Gear Games. This app is unaffiliated with Grinding Gear Games.</small>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
