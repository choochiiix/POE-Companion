import { useId, useMemo, useState, type ReactNode } from 'react';
import { Artwork } from './Artwork';
import { ComponentDetails } from './ComponentDetails';
import { EffectRows } from './GemEffects';
import { gemReference } from './gem-card';
import type { SkillGem } from './skills-types';
import './gem-reference.css';

export function GemIcon({ gem }: { gem: SkillGem }) {
  return <Artwork name={gem.name} src={gem.icon} kind={gem.kind === 'support' ? 'support' : 'skill'} />;
}

function GemFacts({ facts }: { facts: [string, string][] }) {
  if (!facts.length) return null;
  return <dl className="gem-facts">
    {facts.map(([label, value]) =>
      <div key={label} data-wide={label === 'Requires' || label === 'Weapon' || label === 'Level breakdown'}>
        <dt>{label}</dt>
        <dd>{value.replaceAll('PerMinute', ' per minute')}</dd>
      </div>)}
  </dl>;
}

function partLabel(name: string) {
  return name.replaceAll('<<support_context_spell>>', 'Spell').replaceAll('<<support_context_attack>>', 'Attack');
}

type GemViewProps = {
  selectedGem: SkillGem;
  role: SkillGem['gemType'];
  level: number;
  quality: number;
  controls: ReactNode;
  tools: ReactNode;
};

export function GemCardView({ selectedGem, role, level, quality, tools, controls }: GemViewProps) {
  const uid = useId();
  const [current, setCurrent] = useState(0);
  const { common, pages } = useMemo(() => gemReference(selectedGem, level, quality), [selectedGem, level, quality]);
  const card = pages[current];
  const hasTabs = pages.length > 1;
  const support = selectedGem.kind === 'support';
  const definition = card.part?.skill ?? selectedGem.skillDefinitions.find(d => d.primary) ?? selectedGem.skillDefinitions[0];
  const selectedSet = card.part?.set ?? definition?.statSets[0];
  const description = selectedGem.description || pages[0].part?.skill.description || selectedGem.skillDefinitions[0]?.description;
  const extraDescription = card.part?.skill.description;
  const qualityLines = quality === 0
    ? card.qualityEffects.map(line => line.replace(/\b0 \(0–(-?[\d.]+)\)/g, (_, end: string) =>
      end.startsWith('-') ? '0 to −' + end.slice(1) : '0–' + end))
    : card.qualityEffects;
  return (
    <article className="gem-card" data-gem-role={role}>
      <div className="gem-reference">
        <header className="poe2-skill-detail-title">
          <GemIcon gem={selectedGem}/>
          <div>
            <h3>{selectedGem.name}</h3>
            <p className="gem-tags"><strong>{card.type}</strong>{card.tags && <span>{card.tags}</span>}</p>
          </div>
        </header>
        {!support && controls}
        <GemFacts facts={common}/>
        {description && <p className="gem-flavour">{description}</p>}
        {hasTabs && <div className="gem-tabs" role="tablist" aria-label="Skill parts">
          {pages.map(({ part }, index) => <button type="button" role="tab" key={index}
            id={uid + '-tab-' + index} aria-selected={index === current} aria-controls={uid + '-effects'}
            tabIndex={index === current ? 0 : -1} onClick={() => setCurrent(index)}
            onKeyDown={event => {
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? pages.length - 1
                : event.key === 'ArrowRight' ? (index + 1) % pages.length
                : event.key === 'ArrowLeft' ? (index + pages.length - 1) % pages.length : -1;
              if (next < 0) return;
              event.preventDefault();
              setCurrent(next);
              document.getElementById(uid + '-tab-' + next)?.focus();
            }}>{partLabel(part!.name)}</button>)}
        </div>}
        <div className="gem-part" id={uid + '-effects'} role={hasTabs ? 'tabpanel' : undefined}
          tabIndex={hasTabs ? 0 : undefined} aria-labelledby={hasTabs ? uid + '-tab-' + current : undefined}>
          {!hasTabs && <h4 className="gem-rule">{support ? 'Support effects' : 'Skill effects'}</h4>}
          {extraDescription && extraDescription !== description && <p className="gem-flavour">{extraDescription}</p>}
          <GemFacts facts={card.facts}/>
          {card.effects.length ? <EffectRows lines={card.effects}/>
            : <p className="gem-no-effects">No modifier text supplied for this part at this level.</p>}
          {(qualityLines.length > 0 || (current === 0 && selectedGem.qualityApplicable)) &&
            <section className="gem-quality">
              <h4 className="gem-rule">Additional effects from quality</h4>
              {qualityLines.length ? <EffectRows lines={qualityLines}/> : <p>Quality text unavailable</p>}
            </section>}
        </div>
      </div>
      {support && controls}
      <div className="gem-utilities">
        {tools}
        {selectedSet && definition && <ComponentDetails gem={selectedGem} preview selection={{
          gemId: selectedGem.id, definitionId: definition.id, setId: selectedSet.id,
          level, quality, additional: false,
        }}/>}
      </div>
    </article>
  );
}
