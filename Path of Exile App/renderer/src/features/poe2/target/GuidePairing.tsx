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
    <div className="target-pairing-selects">
      <label>My character
        <SpringSelect aria-label="My character" value={lab.id} onChange={event => lab.select(event.target.value)}>
          {builds.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </SpringSelect>
      </label>
      <label>Guide stage
        <SpringSelect aria-label="Guide stage" value={target?.id ?? ''} onChange={event => choose(event.target.value)}>
          <option value="">Choose a saved stage</option>
          {choices.map(entry => {
            const stage = describeBuild(entry.build);
            return <option key={entry.id} value={entry.id}>{entry.name} · Lv {stage.level} · {stage.title}</option>;
          })}
        </SpringSelect>
      </label>
    </div>
    {temporary && <p role="status">This pairing is held in session memory until refresh.</p>}
    <div className="target-pairing-import">
      <div className="experiment-actions">
        <Button size="sm" variant="ghost" onClick={() => location.hash = 'character'}><GitFork size={14} aria-hidden="true"/>Manage variants</Button>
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
