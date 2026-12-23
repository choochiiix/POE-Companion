import type { CSSProperties } from 'react';
import { CharacterIcon, SkillsIcon } from '@/components/ui/icons';
import { characterPortrait } from '../character-model';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import { localArt } from '../canvas/source-card-model';
import type { GuideContext } from './types';
import './portrait-style.css';

function string(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function artStyle(art: NonNullable<ReturnType<typeof characterPortrait>>): CSSProperties {
  if (art.size === 'cover') return { width: '100%', height: '100%', objectFit: 'cover', objectPosition: art.position };
  const [width, height] = art.size.split(' ').map(value => Number.parseFloat(value));
  const [x, y] = art.position.split(' ').map(value => Number.parseFloat(value));
  if (![width, height, x, y].every(Number.isFinite)) return { width: '100%', height: '100%', objectFit: 'contain' };
  return { position: 'absolute', width: width + '%', height: height + '%',
    left: -(width - 100) * x / 100 + '%', top: -(height - 100) * y / 100 + '%' };
}

export function Portrait({ build, data }: GuideContext) {
  const className = string(build.className);
  const ascendancy = string(build.ascendancy);
  const level = typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? build.level : undefined;
  const sourceClass = data.characters.classes.find(value => value.name === className);
  const art = characterPortrait(sourceClass, ascendancy ?? '');
  const weaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const group = resolveSelectedSkillGroup(build.poe2Skills, weaponSet);
  const gemId = string(group?.skillId) ?? string(group?.id);
  const gem = data.skills.gems.find(value => value.id === gemId && value.kind === 'active');
  const skillName = gem?.name ?? string(group?.name);
  const gemArt = localArt(gem?.icon);
  const supports = Array.isArray(group?.supports) ? group.supports.flatMap(id => {
    const spec = data.skills.gems.find(value => value.kind === 'support' && value.id === id);
    return spec ? [spec] : [];
  }) : [];
  const metadata = group?.supportMetadata && typeof group.supportMetadata === 'object' && !Array.isArray(group.supportMetadata)
    ? group.supportMetadata as Record<string, { enabled?: boolean }> : undefined;
  const activeSupports = supports.filter(support => metadata?.[support.id]?.enabled !== false);
  const skillDetails = [
    typeof group?.level === 'number' ? 'Level ' + group.level : undefined,
    typeof group?.quality === 'number' ? 'Quality ' + group.quality + '%' : undefined,
    gem?.gemType === 'spirit' ? 'Spirit gem' : gem ? 'Active skill gem' : undefined,
  ].filter(Boolean).join(' · ');

  return <section className="guide-portrait" aria-label="Character portrait and active skill">
    <div className="guide-portrait-visual">
      <div className="guide-portrait-image">
        {art ? <img src={art.url} alt={art.name ? art.name + ' character artwork' : 'Class artwork'} style={artStyle(art)} loading="eager" />
          : <CharacterIcon size={72} aria-hidden />}
      </div>
    </div>
    <div className="guide-portrait-content">
      <div className="guide-portrait-identity">
        <p className="guide-portrait-kicker">{className ? ascendancy ? className + ' · Ascendancy' : 'Character class' : 'Character overview'}</p>
        <strong className="guide-portrait-class">{ascendancy || className || 'Class not selected'}</strong>
        <div className="guide-portrait-facts">
          {level !== undefined && <span><b>{level}</b> Character level</span>}
          {className && ascendancy && <span>{className}</span>}
          {level === undefined && <span>Character level unavailable</span>}
          <span>Weapon set {weaponSet}</span>
        </div>
      </div>
      <div className="guide-portrait-skill">
        <span className="guide-portrait-kicker">Selected skill · Set {weaponSet}</span>
        <div className="guide-portrait-skill-main">
          <div className="guide-portrait-gem">
            {gemArt ? <img src={gemArt} alt="" loading="eager" /> : <SkillsIcon size={27} aria-hidden />}
          </div>
          <div>
            <strong>{skillName || 'No active skill selected'}</strong>
            {skillDetails ? <small>{skillDetails}</small> : <small>{group ? 'Exact gem source unavailable' : 'Select an enabled skill group in the build to include it.'}</small>}
          </div>
        </div>
        {activeSupports.length > 0 && <div className="guide-portrait-supports" aria-label="Enabled support gems">
          {activeSupports.slice(0, 5).map((support, index) => {
            const art = localArt(support.icon);
            return <span key={support.id + ':' + index} title={support.name} aria-label={support.name}>
              {art ? <img src={art} alt={support.name} loading="eager"/> : <SkillsIcon size={17} aria-hidden />}
              <small>{support.name}</small>
            </span>;
          })}
          {activeSupports.length > 5 && <small>+{activeSupports.length - 5} more</small>}
        </div>}
      </div>
    </div>
  </section>;
}
