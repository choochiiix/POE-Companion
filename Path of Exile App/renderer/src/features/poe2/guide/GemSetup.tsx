import { useMemo } from 'react';
import { Artwork } from '../Artwork';
import type { GuideContext } from './types';
import { guideGemGroups, type GuideGem, type GuideSkillGroup } from './gem-setup-model';
import './gem-setup.css';

function GemArt({ entry, kind }: { entry: GuideGem; kind: 'skill' | 'support' }) {
  return <Artwork kind={kind} name={entry.name} src={entry.gem?.icon}/>;
}

function SavedLevels({ entry }: { entry: GuideGem }) {
  return <span className="guide-gem-levels"><span>Lv <b>{entry.level ?? '?'}</b></span><span>Q <b>{entry.quality === undefined ? '?' : `${entry.quality}%`}</b></span></span>;
}

function SupportSlot({ entry, slot, linksKnown }: { entry?: GuideGem; slot: number; linksKnown: boolean }) {
  return <div className="guide-support-slot" data-state={!entry ? linksKnown ? 'empty' : 'unknown' : entry.disabled ? 'disabled' : entry.unresolved ? 'unknown' : 'saved'}>
    <span className="guide-socket-index">{slot > 5 ? '+' : slot}</span>
    {entry ? <><GemArt entry={entry} kind="support"/><strong>{entry.name}</strong><SavedLevels entry={entry}/>
      {entry.multiplier !== undefined && <small className="guide-gem-cost">Cost {entry.multiplier}%</small>}
      {(entry.disabled || entry.unresolved) && <small className="guide-gem-status">{entry.disabled ? entry.unresolved ? 'Disabled · unresolved' : 'Disabled' : 'Unverified / missing source'}</small>}
    </> : <><span className="guide-empty-socket" aria-hidden="true"/><strong>{linksKnown ? 'Empty' : 'Unknown'}</strong><small>{linksKnown ? 'Unlinked' : 'Link unspecified'}</small></>}
  </div>;
}

function SkillGroup({ group }: { group: GuideSkillGroup }) {
  const linked = group.sockets.filter(Boolean).length + group.imported.length;
  const facts = [...group.sockets, ...group.imported].filter((row): row is GuideGem => !!row && !row.disabled && !row.unresolved && !!row.effect);
  return <article className="guide-gem-group" data-selected={group.selected} data-enabled={group.enabled}>
    <header className="guide-gem-group-hero">
      <GemArt entry={group.main} kind="skill"/>
      <div className="guide-gem-group-name"><h4>{group.main.name}</h4>{group.name !== group.main.name && <span>{group.name}</span>}
        <div className="guide-gem-role"><span>{group.main.gem?.card?.type ?? (group.main.gem?.gemType === 'spirit' ? 'Spirit' : 'Active skill')}</span>{group.part && <span>{group.part}</span>}</div>
        <SavedLevels entry={group.main}/>
      </div>
      <div className="guide-gem-group-flags"><span>{group.linksKnown ? `${linked} linked` : 'Links unknown'}</span>{group.selected && <span className="guide-gem-selected">Selected group</span>}{!group.enabled && <span className="guide-gem-status">Disabled group</span>}{group.main.unresolved && <span className="guide-gem-status">Source / settings unresolved</span>}</div>
    </header>
    {group.facts.length > 0 && <dl className="guide-gem-facts">{group.facts.map(([key,value]) => <div key={key}><dt>{key === 'Cost' ? 'Base cost' : key}</dt><dd>{value}</dd></div>)}</dl>}
    <div className="guide-socket-strip" aria-label={`${group.name} five support sockets`}>
      {group.sockets.map((entry,index) => <SupportSlot key={index} entry={entry} slot={index+1} linksKnown={group.linksKnown}/>)}
    </div>
    {group.imported.length > 0 && <div className="guide-imported-sockets"><span>Additional imported links</span><div className="guide-socket-strip">{group.imported.map((entry,index) => <SupportSlot key={`${entry.id}:${index}`} entry={entry} slot={index+6} linksKnown/>)}</div></div>}
    {!!facts.length && <div className="guide-support-facts"><h5>Source support effects</h5><ul>{facts.map((entry,index) => <li key={`${entry.id}:${index}`}><strong>{entry.name}</strong><span>{entry.effect}</span></li>)}</ul></div>}
    {group.warnings.length > 0 && <ul className="guide-gem-warnings">{group.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
  </article>;
}

export function GemSetup({ build, data }: GuideContext) {
  const groups = useMemo(() => guideGemGroups(build, data.skills.gems), [build, data.skills.gems]);
  const sets = [...new Set(groups.map(group => group.set))].sort((a,b) => a-b);
  const activeSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  if (!groups.length) return <p className="guide-gem-empty">No skill groups saved in this build.</p>;
  return <div className="guide-gem-setup">
    {sets.map(set => {
      const rows = groups.filter(group => group.set === set).sort((a,b) => Number(b.selected)-Number(a.selected));
      return <section className="guide-gem-weapon-set" key={set}>
        <header><h3>Weapon set {set}</h3><span>{set === activeSet ? 'Active set · ' : ''}{rows.length} {rows.length === 1 ? 'skill group' : 'skill groups'}</span></header>
        {rows.map(group => <SkillGroup key={group.id} group={group}/>)}
      </section>;
    })}
    <p className="guide-gem-note">Levels, quality and socket order are saved inputs. Cost multipliers and effects come from the selected source records.</p>
  </div>;
}
