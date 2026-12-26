import { useEffect, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { ChevronRight, Target, Zap } from '@/components/ui/icons';
import { characterPortrait, normalizeCharacterIdentity, type Poe2CharacterData } from '../character-model';
import { useTarget } from '../target/useTarget';
import { openTool } from '../tools';
import type { Build } from '../platform';

export function Crest() {
  return <svg aria-hidden width="29" height="30" viewBox="0 0 32 34" fill="none">
    <path d="M16 2 30 11 27 24 16 32 5 24 2 11Z" stroke="currentColor" strokeOpacity=".65" strokeWidth="1.5"/>
    <path d="M16 3V31M5 12 27 23M27 12 5 23" stroke="currentColor" strokeOpacity=".43"/>
    <path d="m16 4 6 12-6 13-6-13Z" fill="currentColor"/>
    <path d="m16 10 3 6-3 6-3-6Z" fill="var(--nav)"/>
    <path d="m4 11 9 5-7 8L2 11Zm24 0-9 5 7 8 4-13Z" fill="currentColor" fillOpacity=".38"/>
  </svg>;
}
export function RailPortrait({ build, showIdentity }: { build: Build; showIdentity?: boolean }) {
  const [data, show] = useState<Poe2CharacterData>();
  useEffect(() => {
    let live = true;
    fetchJson<Poe2CharacterData>('/poe2/character/classes.json').then(value => {
      if (live) show(value);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  const classes = Array.isArray(data?.classes) ? data.classes : [];
  const identity = normalizeCharacterIdentity(build, classes);
  const row = classes.find(row => row.name === identity.className);
  const art = characterPortrait(row, identity.ascendancy);
  return <>
    <span className="rail-portrait" aria-hidden>
      {art ? <i style={{backgroundImage:'url("' + art.url + '")', backgroundSize:art.size, backgroundPosition:art.position}}/> : <Crest/>}
    </span>
    {showIdentity && row && <small className="active-identity">
      Level {identity.level} · {identity.ascendancy || identity.className}
    </small>}
  </>;
}
export function RailShortcut() {
  const { target } = useTarget();
  return <button className="rail-feature" onClick={() => openTool(target ? 'target' : 'draft')}
    title={target ? 'Review progress toward ' + target.name : 'Deal a new Wild Draft'}>
    {target ? <RailPortrait build={target.build}/> : <span className="rail-shuffle"><Zap size={18}/></span>}
    <span><small>{target ? <><Target size={11}/> Target build</> : 'Inspiration'}</small>
      <strong>{target?.name || 'Wild Draft'}</strong></span>
    <ChevronRight size={13}/>
  </button>;
}
