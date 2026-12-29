import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Artwork } from './Artwork';
import { gemCard } from './gem-card';
import { supportAssessment, supportSockets } from './skills-model';
import type { PoE2SkillGroup, SkillGem } from './skills-types';

type Links = Pick<PoE2SkillGroup, 'supports' | 'supportMetadata'>;
const emptySupports: string[] = [];
type Props = {
  skill: SkillGem;
  gems: SkillGem[];
  options: { gem: SkillGem; assessment: { state: string } }[];
  skillTypes: string[];
  group?: Record<string, unknown>;
  set: number;
  full: boolean;
  searchForId?: string;
  onSearchIntentHandled?: () => void;
  onInspectSkill: () => void;
  onChange: (links: Links) => void;
};

export function SupportSockets({ skill, gems, options, skillTypes, group, set, full, searchForId, onSearchIntentHandled, onInspectSkill, onChange }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const searchIntent = useRef('');
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<number>();
  const [limit, setLimit] = useState(40);
  const ids = Array.isArray(group?.supports) ? group.supports as string[] : emptySupports;
  const metadata = group?.supportMetadata as Links['supportMetadata'];
  const slots = supportSockets(ids, metadata);
  const index = target ?? slots.indexOf('');
  const current = gems.find(gem => gem.id === slots[index]);
  const term = query.trim().toLowerCase();
  const { compatible: compatibleSupports, conflicts: unsupportedSupports } = useMemo(() => {
    const linked = new Set(ids);
    const available = new Set(options.map(row => row.gem.id));
    const compatible = options.filter(({ gem }) => !linked.has(gem.id)).map(row => {
      const effects = gemCard(row.gem, 1, 0).effects;
      return { ...row, effects, searchText: [row.gem.name, row.gem.description,
        ...row.gem.tagLabels, ...effects].join(' ').toLowerCase() };
    });
    const conflicts = gems.filter(gem => gem.kind === 'support' && gem.selectable &&
        !linked.has(gem.id) && !available.has(gem.id))
      .map(gem => {
        const effects = gemCard(gem, 1, 0).effects;
        return { gem, assessment: supportAssessment(skill, gem, skillTypes), effects,
          searchText: [gem.name, gem.description, ...gem.tagLabels, ...effects].join(' ').toLowerCase() };
      });
    return { compatible, conflicts };
  }, [gems, ids, options, skill, skillTypes]);
  const compatible = useMemo(() => compatibleSupports.filter(row => !term || row.searchText.includes(term)),
    [compatibleSupports, term]);
  const conflicts = useMemo(() => unsupportedSupports.filter(row => !term || row.searchText.includes(term)),
    [unsupportedSupports, term]);
  const blocked = !skill.selectable || (!group && full);

  useEffect(() => {
    if (!searchForId) return;
    const suggested = options.find(row => row.gem.id === searchForId)?.gem;
    if (suggested && !blocked) {
      searchIntent.current = suggested.name;
      setTarget(undefined);
      setQuery(suggested.name);
      setLimit(40);
      requestAnimationFrame(() => search.current?.focus());
    }
    onSearchIntentHandled?.();
  }, [searchForId]);

  function link(id: string) {
    if (blocked || index < 0 || (id && !compatible.some(row => row.gem.id === id))) return;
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
    searchIntent.current = '';
    setQuery('');
    setTarget(undefined);
    setLimit(40);
  }

  return <section className="socket-panel" tabIndex={-1} aria-label={`${skill.name} support sockets`}>
    <header className="skill-panel-heading">
      <h2>Support sockets</h2><span>{slots.filter(Boolean).length} / 5</span>
      <div className="skills-jump">
        <Button variant="outline" size="xs" onClick={onInspectSkill}>Main skill</Button>
      </div>
    </header>
    <div className="socket-rack">
      {slots.map((id, i) => {
        const gem = gems.find(row => row.id === id);
        const name = gem?.name ?? 'Empty';
        return <button type="button" key={i} disabled={blocked} aria-pressed={i === index}
          aria-label={`Socket ${i + 1} · ${name} · ${gem ? 'occupied' : 'available'}`} title={name}
          data-filled={!!gem} onClick={() => {
            setTarget(i);
            setQuery(searchIntent.current);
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
        <strong>Replace {current.name} · socket {index + 1}</strong>
        <Button variant="outline" disabled={blocked} onClick={() => link('')}>Remove</Button>
      </div> : index < 0 ? <p>All five sockets are filled. Select one to replace a support.</p>
        : <strong>Socket {index + 1} · {skill.name}</strong>}
      {ids.length > 5 && <p>{ids.length - 5} imported links exceed the five-socket rack and stay in support settings.</p>}
      {blocked ? <p>{full ? 'Skill group limit reached.' : skill.selectabilityReason}</p>
        : !group ? <p>Adding a support creates a {skill.name} group in Set {set}.</p>
        : group.selected !== true && <p>Adding a support selects {String(group.name ?? skill.name)} in Set {set}.</p>}
      {index >= 0 && !blocked && <>
        <Input ref={search} type="search" aria-label="Search compatible supports"
          placeholder="Search support, tag or effect" value={query}
          onChange={event => { searchIntent.current = ''; setQuery(event.target.value); setLimit(40); }}/>
        <span role="status">{compatible.length} compatible {compatible.length === 1 ? 'support' : 'supports'}
          {conflicts.length ? ` · ${conflicts.length} not compatible or unverified` : ''}</span>
      </>}
    </div>
    {index >= 0 && !blocked && <div className="socket-results" key={index + ':' + query}>
      {compatible.slice(0, limit).map(({ gem, assessment, effects }, row) =>
        <Fragment key={gem.id}>
          {compatible[row - 1]?.assessment.state !== assessment.state &&
            <h3>{assessment.state === 'recommended' ? 'Recommended' : 'Other compatible supports'}</h3>}
          <button type="button" aria-label={`Add ${gem.name} to socket ${index + 1}`} onClick={() => link(gem.id)}>
            <Artwork kind="support" name={gem.name} src={gem.icon}/>
            <span><strong>{gem.name}</strong>
              {effects.length ? effects.map(line => <small key={line}>{line}</small>)
                : <small>Direct modifier text unavailable in the source data.</small>}
            </span>
            <span className="socket-result-action"><Plus size={15}/><small>Link support</small></span>
          </button>
        </Fragment>)}
      {compatible.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + 40)}>Load more supports</Button>}
      {!compatible.length && <p>{term ? 'No compatible matches. Check the excluded supports below or try another search.'
        : 'No further supports are confirmed compatible with this skill.'}</p>}
      {conflicts.length > 0 && <details className="socket-conflicts" open={Boolean(term)}>
        <summary>{conflicts.length} support{conflicts.length === 1 ? '' : 's'} not confirmed for this skill</summary>
        <p>Incompatible supports are blocked. Unverified pairings stay unavailable until their source rules confirm them.</p>
        {conflicts.slice(0, limit).map(({ gem, assessment, effects }) => <article className="socket-conflict" key={gem.id}>
          <Artwork kind="support" name={gem.name} src={gem.icon}/>
          <div><strong>{gem.name}</strong><small>{assessment.message || 'The skill and support rules do not allow this pairing.'}</small>
            {effects.slice(0, 2).map(line => <small key={line}>{line}</small>)}</div>
          <span>{assessment.state === 'ineligible' ? 'Incompatible' : 'Unverified'}</span>
        </article>)}
      </details>}
    </div>}
  </section>;
}
