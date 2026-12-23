import { Fragment, useRef, useState } from 'react';
import { Plus } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Artwork } from './Artwork';
import { gemCard } from './gem-card';
import { supportSockets } from './skills-model';
import type { PoE2SkillGroup, SkillGem } from './skills-types';

type Links = Pick<PoE2SkillGroup, 'supports' | 'supportMetadata'>;
type Props = {
  skill: SkillGem;
  gems: SkillGem[];
  options: { gem: SkillGem; assessment: { state: string } }[];
  group?: Record<string, unknown>;
  set: number;
  full: boolean;
  onChange: (links: Links) => void;
};

export function SupportSockets({ skill, gems, options, group, set, full, onChange }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<number>();
  const [limit, setLimit] = useState(40);
  const ids = (group?.supports ?? []) as string[];
  const metadata = group?.supportMetadata as Links['supportMetadata'];
  const slots = supportSockets(ids, metadata);
  const index = target ?? slots.indexOf('');
  const current = gems.find(gem => gem.id === slots[index]);
  const term = query.trim().toLowerCase();
  const matches = options.filter(({ gem }) => !ids.includes(gem.id))
    .map(row => ({ ...row, effects: gemCard(row.gem, 1, 0).effects }))
    .filter(({ gem, effects }) => !term ||
      [gem.name, gem.description, ...gem.tagLabels, ...effects].join(' ').toLowerCase().includes(term));
  const blocked = !skill.selectable || (!group && full);

  function link(id: string) {
    if (blocked || index < 0 || (id && !matches.some(row => row.gem.id === id))) return;
    const next = slots.slice();
    next[index] = id;
    // Keep any extra imported links and their metadata until explicitly removed.
    const supports = [...next.filter(Boolean), ...ids.slice(5)];
    const supportMetadata: Links['supportMetadata'] = {};
    for (const support of supports) {
      const position = next.indexOf(support);
      if (position >= 0) supportMetadata[support] = { ...metadata?.[support], socket: position + 1 };
      else if (metadata?.[support]) supportMetadata[support] = metadata[support];
    }
    onChange({ supports, supportMetadata });
    setQuery('');
    setTarget(undefined);
    setLimit(40);
  }

  return <section className="socket-panel" aria-label="Support sockets">
    <header className="skill-panel-heading">
      <h2>Support sockets</h2><span>{slots.filter(Boolean).length} / 5</span>
    </header>
    <div className="socket-rack">
      {slots.map((id, i) => {
        const gem = gems.find(row => row.id === id);
        const name = gem?.name ?? 'Empty';
        return <button type="button" key={i} aria-pressed={i === index}
          aria-label={`Socket ${i + 1} · ${name}`} title={name}
          data-filled={!!gem} onClick={() => {
            setTarget(i);
            setQuery('');
            setLimit(40);
            requestAnimationFrame(() => search.current?.focus());
          }}>
          <span>{gem ? <Artwork kind="support" name={gem.name} src={gem.icon}/> : <Plus size={18}/>}</span>
          <small>{gem ? name : `Slot ${i + 1}`}</small>
        </button>;
      })}
    </div>
    <div className="socket-tools">
      {current ? <div className="socket-current">
        <strong>Replace {current.name}</strong>
        <Button variant="outline" onClick={() => link('')}>Remove</Button>
      </div> : index < 0 ? <p>All five sockets are filled. Select a gem to replace or remove it.</p>
        : <strong>Socket {index + 1} · {skill.name}</strong>}
      {ids.length > 5 && <p>{ids.length - 5} additional imported links retained in support settings.</p>}
      {blocked ? <p>{full ? 'Skill group limit reached.' : skill.selectabilityReason}</p>
        : !group ? <p>Choosing a support adds {skill.name} to weapon set {set}.</p>
        : group.selected !== true && <p>Changing a socket selects {String(group.name)} in set {set}.</p>}
      {index >= 0 && !blocked && <>
        <Input ref={search} type="search" aria-label="Search compatible supports"
          placeholder="Search by support, tag or effect" value={query}
          onChange={event => { setQuery(event.target.value); setLimit(40); }}/>
        <span role="status">{matches.length} compatible {matches.length === 1 ? 'support' : 'supports'}</span>
      </>}
    </div>
    {index >= 0 && !blocked && <div className="socket-results" key={index + ':' + query}>
      {matches.slice(0, limit).map(({ gem, assessment, effects }, row) =>
        <Fragment key={gem.id}>
          {matches[row - 1]?.assessment.state !== assessment.state &&
            <h3>{assessment.state === 'recommended' ? 'Recommended' : 'Other compatible supports'}</h3>}
          <button type="button" aria-label={`Socket ${gem.name}`} onClick={() => link(gem.id)}>
            <Artwork kind="support" name={gem.name} src={gem.icon}/>
            <span><strong>{gem.name}</strong>
              {effects.length ? effects.map(line => <small key={line}>{line}</small>)
                : <small>Direct modifier text unavailable in the source data.</small>}
            </span>
            <Plus size={15}/>
          </button>
        </Fragment>)}
      {matches.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + 40)}>Load more supports</Button>}
      {!matches.length && <p>{term ? 'No matches. Try a different name or effect.'
        : 'No further supports are confirmed compatible with this skill.'}</p>}
    </div>}
  </section>;
}
