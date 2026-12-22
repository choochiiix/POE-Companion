import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { channelRelease, debuffWindow, singlePoison } from '../../../../calculation-engine/poe2/effect-window.ts';
import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/model.ts';

type Window = NonNullable<Poe2CalculationInput['effectWindow']>;
const format = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 4 });

export function EffectWindow({ value }: { value: Window }) {
  const [duration, setDuration] = useState('');
  const [count, setCount] = useState('');
  const [events, setEvents] = useState('');
  const { id, source, level, quality } = value;
  const release = count ? channelRelease(source, Number(count)) : undefined;
  const poison = count && duration ? singlePoison(source, Number(count), Number(duration)) : undefined;
  const starts = /^\s*\d+(?:\s*,\s*\d+)*\s*$/.test(events) ? events.split(',').map(Number) : undefined;
  const debuff = source.kind === 'debuff' && duration && starts && (!source.spreadMore || count) ?
    debuffWindow(source, Number(duration), starts, Number(count)) : undefined;
  const title = source.kind === 'release' ? 'Channel release' : source.kind === 'poison' ? 'Single poison' : 'Chaos debuff';
  return <details className="poe2-calc-breakdown" style={{ overflowWrap: 'anywhere' }}>
    <summary>{title} · level {level} · quality {quality}</summary>
    <p>{id} · one target, before external modifiers, mitigation and final rounding. This scenario excludes other components.</p>
    {source.kind === 'release' ? <>
      <p>Base Fire {source.minimum}–{source.maximum} · {source.morePerStage}% more per stage · maximum {source.maxStages} stages.
        Action time, resource supply and channel cost remain unresolved.</p>
      <label>Release stages<Input type="number" min="1" max={source.maxStages} step="1" value={count} onChange={e=>setCount(e.target.value)} /></label>
      <p role="status">{release ? `+${release.more}% more · ${format(release.minimum)}–${format(release.maximum)} Fire · ${format(release.radiusMetres)} m radius` :
        'Enter a whole stage within the source limit.'}</p>
    </> : <>
      <p>Duration {source.durationMs} ms</p>
      {source.kind === 'debuff' ?
        <p>{source.chaosPerMinute} Chaos per minute ÷ 60 · {source.qualityMs} ms from quality.
          {' '}Assume one debuff of equal strength on each application. Overlapping intervals count once.</p> :
        <p>Quality adds {source.qualityMore}% more Poison magnitude. Supply one applied poison before this quality bonus. Chance and other stacks are excluded.</p>}
      <div className="poe2-calc-scenario">
        <label>Observation window (ms)<Input type="number" step="1" min="1" value={duration} onChange={e=>setDuration(e.target.value)} /></label>
        {source.kind === 'debuff' && <label>Application times (ms, comma separated)<Input placeholder="0, 3000" value={events} onChange={e=>setEvents(e.target.value)} /></label>}
        {(source.kind === 'poison' || source.spreadMore > 0) && <label>{source.kind === 'poison' ? 'Base poison damage per second' : 'Prior spreads'}
          <Input type="number" min="0" step={source.kind === 'poison' ? 'any' : 1} value={count} onChange={e=>setCount(e.target.value)} /></label>}
      </div>
      <p role="status">{debuff ?
        `${format(debuff.perSecond)} Chaos/s after ${debuff.more}% more · ${debuff.activeMs} ms active (${format(100*debuff.uptime)}%) · ${format(debuff.damage)} Chaos · ${format(debuff.averagePerSecond)} average Chaos/s. Separate base Decay buildup ${format(debuff.baseDecayPerSecond)}/s.` :
        poison ? `${format(poison.perSecond)} Poison/s × ${poison.activeMs} ms ÷ 1,000 = ${format(poison.damage)} damage` :
          'Enter nonnegative values and whole times within a positive observation window.'}</p>
    </>}
  </details>;
}
