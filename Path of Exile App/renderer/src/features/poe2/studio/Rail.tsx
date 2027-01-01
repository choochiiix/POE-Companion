import { useEffect, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { SpringSelect } from '@/components/ui/spring-select';
import { Button } from '@/components/ui/button';
import { ChevronRight, ShieldCheck, Target, Zap } from '@/components/ui/icons';
import { characterPortrait, normalizeCharacterIdentity, type Poe2CharacterData } from '../character-model';
import { useLab } from '../intelligence/lab';
import { useProtection } from '../discovery/InteractionChecks';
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
function PortraitArt({ art }: { art: NonNullable<ReturnType<typeof characterPortrait>> }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Crest/>;
  return <i style={{
    backgroundImage: 'url("' + art.url + '")',
    backgroundSize: art.size,
    backgroundPosition: art.position,
  }}>
    {/* The sprite is a CSS background, which doesn't dispatch an error event. */}
    <img hidden alt="" src={art.url} onError={() => setFailed(true)}/>
  </i>;
}

function usePortraitClasses() {
  const [data, show] = useState<Poe2CharacterData>();
  useEffect(() => {
    let live = true;
    fetchJson<Poe2CharacterData>('/poe2/character/classes.json').then(value => {
      if (live) show(value);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return Array.isArray(data?.classes) ? data.classes : [];
}

function profile(build: Build, classes: Poe2CharacterData['classes']) {
  const identity = normalizeCharacterIdentity(build, classes);
  const row = classes.find(row => row.name === identity.className);
  return {
    art: characterPortrait(row, identity.ascendancy),
    summary: row && `Level ${identity.level} · ${identity.ascendancy || identity.className}`,
    detail: row && [`Level ${identity.level}`, identity.className, identity.ascendancy].filter(Boolean).join(' · '),
  };
}

function RailPortrait({ art }: Pick<ReturnType<typeof profile>, 'art'>) {
  return <span className="rail-portrait" aria-hidden>
    {art ? <PortraitArt key={art.url} art={art}/> : <Crest/>}
  </span>;
}

export function ProtectionShortcut() {
  const { id } = useLab();
  const { protectedNow } = useProtection(id);
  if (!protectedNow) return null;
  return <Button size="icon-sm" variant="ghost" aria-label="Review protected interactions"
    title="Review protected interactions for this build" onClick={() => openTool('protection')}>
    <ShieldCheck size={17} aria-hidden="true"/>
  </Button>;
}

export function ActiveBuild() {
  const { id, entries, select, build } = useLab();
  const classes = usePortraitClasses();
  const current = profile(build, classes);
  return <div className="utility-build poe2-active-build" aria-label="Active PoE2 build">
    <RailPortrait art={current.art}/>
    {current.summary && <small className="active-identity">{current.summary}</small>}
    <SpringSelect value={id} onChange={event => select(event.target.value)}
      title={entries.find(entry => entry.id === id)?.name} aria-label="Select active build"
      data-menu-width="360" data-menu-align="end">
      {entries.map(entry => {
        const { art, detail } = entry.id === id ? current : profile(entry.build, classes);
        return <option key={entry.id} value={entry.id} data-meta={detail}
          data-image={art?.url} data-image-size={art?.size} data-image-position={art?.position}>
          {entry.name}
        </option>;
      })}
    </SpringSelect>
  </div>;
}

function TargetPortrait({ build }: { build: Build }) {
  const classes = usePortraitClasses();
  return <RailPortrait art={profile(build, classes).art}/>;
}
export function RailShortcut() {
  const { target } = useTarget();
  return <button className="rail-feature" onClick={() => openTool(target ? 'target' : 'draft')}
    title={target ? 'Review progress toward ' + target.name : 'Deal a new Wild Draft'}>
    {target ? <TargetPortrait build={target.build}/> : <span className="rail-shuffle"><Zap size={18}/></span>}
    <span>{target && <small><Target size={11}/> Target build</small>}
      <strong>{target?.name || 'Wild Draft'}</strong></span>
    <ChevronRight size={13}/>
  </button>;
}
