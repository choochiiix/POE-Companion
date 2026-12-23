import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, ArrowLeftRight, GitFork, Milestone, Gauge, SkillTreeIcon, SkillsIcon, ItemLibraryIcon, Target, Plus } from '@/components/ui/icons';
import { characterPortrait, type Poe2CharacterData } from '../character-model';
import type { Build } from '../platform';
import { describeBuild } from '../studio/model';
import { openTool } from '../tools';
import { useTarget } from './useTarget';
import { TargetMetrics } from './TargetMetrics';
import { TargetGear } from './TargetGear';
import { TargetSwapOrder } from './TargetSwapOrder';
import { TargetProgression } from './TargetProgression';
import { TargetPassives } from './TargetPassives';
import { TargetSkills } from './TargetSkills';
import './screen.css';

const views = [
  ['Progression', Milestone, TargetProgression],
  ['Equipment', ItemLibraryIcon, TargetGear],
  ['Swap order', ArrowLeftRight, TargetSwapOrder],
  ['Gems', SkillsIcon, TargetSkills],
  ['Passives', SkillTreeIcon, TargetPassives],
  ['Metrics', Gauge, TargetMetrics],
] as const;

function Hero({ entry, characters, goal }: {
  entry: { name: string; build: Build }; characters: Poe2CharacterData; goal?: boolean;
}) {
  const row = describeBuild(entry.build);
  const art = characterPortrait(characters.classes.find(source => source.name === row.className), String(entry.build.ascendancy || ''));
  return <div className="target-hero">
    {art && <span aria-hidden className="studio-portrait" style={{ backgroundImage: 'url("' + art.url + '")',
      backgroundPosition: art.position, backgroundSize: art.size }}/>}
    <div><small>{goal ? 'Target' : 'Current'} · Level {row.level} {row.title}</small>
      <h2>{entry.name}</h2>
      <p>{row.gear.length} equipped · {row.groups.length} skill {row.groups.length === 1 ? 'group' : 'groups'} · {row.nodes} passives</p>
    </div>
  </div>;
}

export default function TargetScreen({ characters }: { characters: Poe2CharacterData }) {
  const { choices, target, current, preferred, temporary, choose } = useTarget();
  const [view, change] = useState<typeof views[number][0]>('Progression');
  const Panel = views.find(([name]) => name === view)![2];
  return <div className="build-target">
    <div className="target-controls">
      <h2><Target size={18}/> Target build</h2>
      <SpringSelect value={target?.id ?? ''} aria-label="Choose a target build" onChange={event => choose(event.target.value)}>
        <option value="">Choose a build or checkpoint</option>
        {choices.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </SpringSelect>
      {target ? <>
        <Button size="sm" variant="outline" onClick={() => openTool('remix')}><GitFork size={14}/> Try parts of target</Button>
        <Button size="sm" variant="ghost" onClick={() => choose('')}>Clear target</Button>
      </> : <Button size="sm" variant="outline" onClick={() => openTool('new')}><Plus size={14}/> New build</Button>}
    </div>
    {temporary && <p role="status">Storage unavailable. This pairing will last until refresh.</p>}
    {preferred && !target && <p role="status">The previous target is unavailable. Choose another build to continue.</p>}
    {target ? <>
      <div className="target-journey">
        <Hero entry={current} characters={characters}/>
        <span aria-hidden><ArrowRight size={20}/></span>
        <Hero entry={target} characters={characters} goal/>
      </div>
      <nav aria-label="Target build details">
        {views.map(([name, Icon]) => <button key={name} aria-pressed={view === name} onClick={() => change(name)}>
          <Icon size={16}/>{name}
        </button>)}
      </nav>
      <div key={current.id + '/' + target.id} className="target-view">
        <Panel current={current.build} target={target.build}/>
      </div>
    </> : <div className="target-welcome">
      <div className="target-journey">
        <Hero entry={current} characters={characters}/>
        <span aria-hidden><ArrowRight size={20}/></span>
        <div className="target-intro"><h2>What are you building toward?</h2>
          <p>Pick a destination to see which rewards, gems, equipment and passive paths separate you from it. Changes to either build update the plan.</p>
          <p>A checkpoint keeps the destination fixed.</p>
        </div>
      </div>
      {choices.length > 0 ? <div className="target-candidates">{choices.slice(0, 12).map(row => {
        const info = describeBuild(row.build);
        return <button key={row.id} onClick={() => choose(row.id)}>
          <Target size={17}/><span><strong>{row.name}</strong><small>Level {info.level} {info.title} · {info.nodes} passives</small></span><ArrowRight size={15}/>
        </button>;
      })}</div> : <p>Create a second build or import one through Settings to compare it with this character.</p>}
    </div>}
  </div>;
}
