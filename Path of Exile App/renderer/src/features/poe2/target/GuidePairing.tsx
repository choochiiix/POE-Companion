import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { GitFork } from '@/components/ui/icons';
import { ForeignTransfer } from '../ForeignTransfer';
import { useLab } from '../intelligence/lab';
import { describeBuild } from '../studio/model';
import { useTarget } from './useTarget';
import './pairing.css';

export function GuidePairing() {
  const lab = useLab();
  const [purpose, setPurpose] = useState<'character' | 'guide'>();
  const { choices, target, choose, temporary } = useTarget();
  const builds = lab.entries;
  return <section className="target-pairing" aria-label="My character and guide stage">
    <header><div><h3>My character and Guide stage</h3><p>Compare the selected character with a saved variant, checkpoint or imported guide stage.</p></div>
      <Button size="sm" variant="outline" onClick={() => location.hash = 'character'}><GitFork size={14} aria-hidden="true"/>Manage variants</Button>
    </header>
    <div className="target-pairing-selects">
      <label>My character
        <SpringSelect aria-label="My character" value={lab.id} onChange={event => lab.select(event.target.value)}>
          {builds.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </SpringSelect>
        <small>{describeBuild(lab.build).level} · {describeBuild(lab.build).title}</small>
      </label>
      <label>Guide stage
        <SpringSelect aria-label="Guide stage" value={target?.id ?? ''} onChange={event => choose(event.target.value)}>
          <option value="">Choose a saved stage</option>
          {choices.map(entry => {
            const stage = describeBuild(entry.build);
            return <option key={entry.id} value={entry.id}>{entry.name} · Lv {stage.level} · {stage.title}</option>;
          })}
        </SpringSelect>
        <small>{target ? `Saved stage · Level ${describeBuild(target.build).level} · ${describeBuild(target.build).title}` : 'Choose a variant or checkpoint by its saved level and setup'}</small>
      </label>
    </div>
    {temporary && <p role="status">This pairing is held in session memory until refresh.</p>}
    <div className="target-pairing-import">
      <div className="experiment-actions">
        <Button size="sm" variant="outline" aria-expanded={purpose === 'character'}
          onClick={() => setPurpose(purpose === 'character' ? undefined : 'character')}>Import my character</Button>
        <Button size="sm" variant="outline" aria-expanded={purpose === 'guide'}
          onClick={() => setPurpose(purpose === 'guide' ? undefined : 'guide')}>Import guide stage</Button>
      </div>
      {purpose && <>
        <p>{purpose === 'guide'
          ? 'Review and pair a new stage with this character. Guidance remains a hint until exact items, rolls and configuration are known.'
          : 'Compare progress before updating this character. Keep your previous build, guide pairing and private notes.'}</p>
        <ForeignTransfer key={purpose} initiallyOpen purpose={purpose}/>
      </>}
    </div>
  </section>;
}
