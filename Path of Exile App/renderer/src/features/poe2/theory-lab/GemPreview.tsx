import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight, RotateCcw } from '@/components/ui/icons';
import { gemCard, gemParts } from '../gem-card';
import type { SkillLevelData } from '../skills-types';
import type { SandboxPlan } from './useSandbox';

// A constant series (common for reservation skills) is better shown as a number.
function levelTrend(rows: SkillLevelData[], attack: boolean) {
  function series(label: string, values: Array<number | undefined>) {
    if (!values.every((value): value is number => value !== undefined && Number.isFinite(value) && value >= 0)) return;
    const peak = Math.max(...values);
    if (Math.min(...values) === peak) return;
    return { label, bars: values.map(value => value / peak) };
  }
  for (const field of ['costs', 'reservations'] as const) {
    for (const resource of Object.keys(rows[0]?.[field] ?? {})) {
      const label = resource.charAt(0).toUpperCase() + resource.slice(1);
      const trend = series(label + (field === 'costs' ? ' cost' : ' reservation'), rows.map(row => row[field]?.[resource]));
      if (trend) return trend;
    }
  }
  if (attack) return series('Attack damage', rows.map(row => row.damageMultiplier));
}

/** Read the chosen part's source rows only. Scrubbing never stages intermediate levels. */
export function GemPreview({ plan }: { plan: SandboxPlan }) {
  const { skill, group, profile } = plan;
  const part = gemParts(skill).find(row => row.skill.id === profile.definition?.id && row.set.id === profile.statSet?.id);
  const current = group.level ?? 1;
  const quality = group.quality ?? 0;
  const sliderId = useId();
  const [preview, setPreview] = useState<number>();
  if (!part) return <p>Choose a skill part in the skill settings to see its gem values.</p>;
  const entries = part.set.levels
    .filter(({ level }) => Number.isInteger(level) && level > 0 && level <= (skill.maxLevel ?? 40))
    .sort((a, b) => a.level - b.level);
  const levels = entries.map(row => row.level);
  const trend = levelTrend(entries, part.skill.types.includes('Attack'));
  if (!levels.includes(current)) return <p>No source values at this level for {part.name}.</p>;
  const level = preview && levels.includes(preview) ? preview : current;
  const comparing = level !== current;
  const card = gemCard(skill, level, quality, part);
  const base = comparing ? gemCard(skill, current, quality, part) : card;
  const facts = card.facts.filter(([key]) => !['Level', 'Quality', 'Requires', 'Weapon', 'Level breakdown'].includes(key));
  function finishPreview(button: HTMLButtonElement, apply: boolean) {
    // Applying a level remounts this keyed preview. Find the new slider in this pane.
    const pane = button.closest('.sandbox-plan');
    if (apply) plan.change({ group: { ...group, level } });
    else setPreview(undefined);
    requestAnimationFrame(() => pane?.querySelector<HTMLInputElement>('.gem-preview input[type="range"]')?.focus());
  }
  return <section className="gem-preview" aria-label="Gem level preview">
    <header>
      <h3>Base gem</h3>
      <span>{trend ? trend.label + ' by level' : part.name}</span>
    </header>
    {levels.length > 1 && <div className="gem-scrub">
      <output htmlFor={sliderId}>Lv. {level}</output>
      <div className="gem-scale">
        {trend && <div className="gem-bars" aria-hidden="true">
          {trend.bars.map((height, index) => (
            <i key={levels[index]} data-reached={levels[index] <= level} data-current={levels[index] === level}
              style={{ height: height * 100 + '%' }}/>
          ))}
        </div>}
        <input type="range" id={sliderId} min={0} max={levels.length - 1}
          value={levels.indexOf(level)} aria-label="Preview gem level" aria-valuetext={part.name + ' · Level ' + level}
          onKeyDown={event => { if (event.key === 'Escape') setPreview(undefined); }}
          onChange={event => setPreview(levels[event.currentTarget.valueAsNumber])}/>
      </div>
      <span>{levels.at(-1)}</span>
    </div>}
    {comparing && <div className="gem-preview-apply">
      <Button size="sm" variant="outline" onClick={event => finishPreview(event.currentTarget, true)}>
        Use level {level}
      </Button>
      <Button size="sm" variant="ghost" onClick={event => finishPreview(event.currentTarget, false)}>
        <RotateCcw size={13}/>Cancel
      </Button>
    </div>}
    {!!facts.length && <dl data-comparing={comparing}>{facts.map(([key, value]) => {
      const prior = base.facts.find(([label]) => label === key)?.[1];
      return <div key={key}><dt>{key}</dt><dd>
        {prior && prior !== value && <span>{prior} <ArrowRight size={12}/></span>} {value}
      </dd></div>;
    })}</dl>}
    <div className="gem-preview-effects">
      {comparing && base.effects.some(text => !card.effects.includes(text)) &&
        <div className="gem-before"><span>Level {current}</span>
          {base.effects.filter(text => !card.effects.includes(text)).map(text => <p key={text}>{text}</p>)}
        </div>}
      {comparing && <span>Preview · Level {level}</span>}
      {card.effects.map(text => <p key={text}>{text}</p>)}
      {quality > 0 && card.qualityEffects.map(text => <p key={text}>{text}</p>)}
    </div>
    {card.facts.filter(([label]) => label === 'Level breakdown' || label === 'Weapon').map(([label, value]) =>
      <small key={label}>{label} · {value}</small>)}
  </section>;
}
