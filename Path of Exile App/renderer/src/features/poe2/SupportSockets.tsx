import { Fragment, useEffect, useId, useMemo, useState, type RefObject } from 'react';
import { BookOpen, ChevronDown, InfoIcon, SearchIcon, Sparkles } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Artwork } from './Artwork';
import { supportCard } from './gem-card';
import { EffectRows } from './GemEffects';
import { supportAssessment, supportSockets } from './skills-model';
import type { PoE2SkillGroup, SkillGem } from './skills-types';
import './support-sockets.css';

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
  search: RefObject<HTMLInputElement | null>;
  searchForId?: string;
  onSearchIntentHandled?: () => void;
  onInspectSkill: () => void;
  onInspectSupport: (gem: SkillGem) => void;
  onChange: (links: Links) => void;
};

function supportResult(gem: SkillGem) {
  const card = supportCard(gem);
  const searchText = [gem.name, gem.description, ...gem.tagLabels, ...card.effects,
    ...card.extra.flatMap(part => [part.name, ...part.lines])]
    .join(' ').replace(/\s+/g, ' ').toLowerCase();
  return { gem, card, searchText };
}

function AdditionalEffects({ extra }: Pick<ReturnType<typeof supportCard>, 'extra'>) {
  return extra.map(part => <div key={part.name} className="effect-part">
    <span>{part.name} · </span>
    <EffectRows lines={part.lines}/>
  </div>);
}

function PreviewEffects({ lines, title = 'Effects', rules = false }: {
  lines: string[];
  title?: string;
  rules?: boolean;
}) {
  if (!lines.length) return null;
  const Icon = rules ? InfoIcon : Sparkles;
  return <div className="preview-effects" data-rules={rules}>
    <h4><Icon size={15} aria-hidden="true"/>{title}</h4>
    <EffectRows lines={lines}/>
  </div>;
}

function SupportPreview({ gem, card, expanded, group, conflict, onInspect }: {
  gem: SkillGem;
  onInspect: Props['onInspectSupport'];
  card: ReturnType<typeof supportCard>;
  expanded: boolean;
  group: string;
  conflict?: { label: string; reason: string };
}) {
  const { effects, facts, extra } = card;
  const cost = facts.find(([label]) => label === 'Cost multiplier')?.[1];
  const details = conflict ? facts : facts.filter(([label]) => label !== 'Cost multiplier');
  // Only move explicit standalone rules. Preserve all other source lines verbatim.
  const rules: string[] = [];
  const modifiers: string[] = [];
  for (const line of effects) {
    const text = line.replace(/\s+/g, ' ').trim();
    const isRule = /^(?:Counts |Supported \w+ (?:can only |cannot |can gain benefits for having up to ))/i.test(text);
    (isRule ? rules : modifiers).push(line);
  }
  return <details className="support-preview" name={group} open={expanded}
    onToggle={event => {
      const element = event.currentTarget;
      if (element.open && element.firstElementChild === document.activeElement) {
        element.scrollIntoView({ block: 'nearest' });
      }
    }}>
    <summary>
      <Artwork kind="support" name={gem.name} src={gem.icon}/>
      <span className="support-name">
        <strong>{gem.name}</strong>
        {conflict && <small className="support-conflict">{conflict.label}</small>}
        {!conflict && cost && <small className="support-cost" title="Cost multiplier">{cost} cost</small>}
      </span>
      <ChevronDown size={15} aria-hidden="true"/>
    </summary>
    <div className="support-preview-copy">
      {conflict && <p>{conflict.reason}</p>}
      {details.length > 0 && <dl>{details.map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {effects.length ? <PreviewEffects lines={modifiers}/>
        : <p>{gem.description || 'Direct modifier text unavailable in the source data.'}</p>}
      <PreviewEffects title="Limits & conditions" lines={rules} rules/>
      {extra.map(part => <PreviewEffects key={part.name} title={part.name} lines={part.lines}/>)}
      <Button size="sm" variant="outline" onClick={() => onInspect(gem)}>
        <BookOpen size={15} aria-hidden="true"/>View gem details
      </Button>
    </div>
  </details>;
}

type EquippedSupport = {
  id: string;
  gem?: SkillGem;
  settings?: NonNullable<Links['supportMetadata']>[string];
  status?: string;
};

function LinkedEffects({ equipped, onInspect }: {
  equipped: EquippedSupport[];
  onInspect: Props['onInspectSupport'];
}) {
  return <section className="linked-effects" aria-label="Socketed support effects">
    {equipped.map(({ id, gem, settings, status }, index) => {
      if (!id) return null;
      const card = gem && supportCard(gem, settings?.level, settings?.quality);
      const cost = card?.facts.find(([label]) => label === 'Cost multiplier')?.[1];
      const source = (index < 5 ? 'Socket ' + (index + 1) : 'Imported') + ' · ' + (gem?.name ?? id);
      return <div className="linked-effect" key={id} role="group" aria-label={source}>
        <span className="effect-slot" aria-hidden="true">{index < 5 ? index + 1 : '+'}</span>
        <div>
          <div className="linked-effect-title">
            {gem ? <button type="button" onClick={() => onInspect(gem)}
              title="View gem details">{gem.name}</button> : <strong>{id}</strong>}
            {!status && cost && <small>Cost multiplier {cost}</small>}
          </div>
          {status ? <p>{status}</p> : <>
            {card?.effects.length
              ? <EffectRows lines={[...card.effects, ...(settings?.quality ? card.qualityEffects : [])]}/>
              : <p>Direct modifier text unavailable in the source data.</p>}
            {card && <AdditionalEffects extra={card.extra}/>}
          </>}
        </div>
      </div>;
    })}
  </section>;
}

export function SupportSockets({
  skill, gems, options, skillTypes, group, set, full, search, searchForId,
  onSearchIntentHandled, onInspectSkill, onInspectSupport, onChange,
}: Props) {
  const previews = useId();
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<number>();
  const [limit, setLimit] = useState(40);
  const ids = Array.isArray(group?.supports) ? group.supports as string[] : emptySupports;
  const metadata = group?.supportMetadata as Links['supportMetadata'];
  const slots = supportSockets(ids, metadata);
  const index = target ?? slots.indexOf('');
  const equipped = [...slots, ...ids.slice(5)].map(id => {
    const gem = gems.find(row => row.id === id);
    const settings = metadata?.[id];
    const status = !id ? undefined : settings?.enabled === false ? 'Disabled'
      : settings?.verified === false || !options.some(row => row.gem.id === id)
        ? 'Unverified' : undefined;
    return { id, gem, settings, status };
  });
  const current = slots[index] && (equipped[index].gem?.name ?? slots[index]);
  const term = query.trim().replace(/\s+/g, ' ').toLowerCase();
  const { compatible: compatibleSupports, conflicts: unsupportedSupports } = useMemo(() => {
    const linked = new Set(ids);
    const available = new Set(options.map(row => row.gem.id));
    const compatible = options.filter(({ gem }) => !linked.has(gem.id))
      .map(({ gem, assessment }) => ({ ...supportResult(gem), assessment }));
    const conflicts = gems.filter(gem => gem.kind === 'support' && gem.selectable &&
        !linked.has(gem.id) && !available.has(gem.id))
      .map(gem => ({ ...supportResult(gem), assessment: supportAssessment(skill, gem, skillTypes) }));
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
      setTarget(undefined);
      setQuery(suggested.name);
      setLimit(40);
      requestAnimationFrame(() => search.current?.focus());
    }
    onSearchIntentHandled?.();
  }, [searchForId]);

  function link(id: string, keyboard: boolean) {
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
    setQuery('');
    setTarget(undefined);
    setLimit(40);
    // The activated button disappears. The shared ref also survives creating the first group.
    if (keyboard) requestAnimationFrame(() => search.current?.focus());
  }

  return <section className="socket-panel" tabIndex={-1} aria-label={`${skill.name} support sockets`}>
    <header className="skill-panel-heading">
      <h2>Equipped supports</h2>
      <span><span className="socket-skill-name">{skill.name} · </span>{slots.filter(Boolean).length} / 5</span>
      <div className="skills-jump">
        <Button variant="outline" size="xs" onClick={onInspectSkill}>Main skill</Button>
      </div>
    </header>
    <div className="socket-rack">
      {equipped.slice(0, 5).map(({ id, gem, status }, i) => {
        const name = gem?.name ?? (id || 'Empty');
        return <button type="button" key={i} disabled={blocked} aria-pressed={i === index}
          aria-label={`Socket ${i + 1} · ${name} · ${status ?? (id ? 'occupied' : 'available')}`} title={name}
          data-filled={!!id} onClick={() => {
            setTarget(target === i ? undefined : i);
            requestAnimationFrame(() => search.current?.focus());
          }}>
          <span>{id ? <Artwork kind="support" name={name} src={gem?.icon}/> : i + 1}</span>
          {id && <small className="socket-name">{name}</small>}
          {status && <small className="socket-status">{status}</small>}
        </button>;
      })}
    </div>
    {ids.length > 0 && <details className="socket-linked" key={term ? 'search' : 'browse'}
      open={!term && (index < 0 || (ids.length === 1 && !current))}>
      <summary>Linked effects · {ids.length}</summary>
      <LinkedEffects equipped={equipped} onInspect={onInspectSupport}/>
    </details>}
    <div className="socket-tools">
      {ids.length > 5 && <p>{ids.length - 5} imported links exceed the five-socket rack and stay in support settings.</p>}
      {blocked ? <p>{full ? 'Skill group limit reached.' : skill.selectabilityReason}</p> : <>
        <div className="socket-search-heading">
          <label htmlFor={searchId}>Search supports</label>
          <span role="status">{compatible.length} compatible{term && conflicts.length > 0 && ` · ${conflicts.length} excluded`}</span>
        </div>
        <div className="socket-search-input">
          <SearchIcon size={15} aria-hidden="true"/>
          <Input ref={search} id={searchId} type="search" aria-label="Search compatible supports"
            placeholder="Name, tag or effect" value={query}
            onChange={event => { setQuery(event.target.value); setLimit(40); }}/>
        </div>
        {current ? <div className="socket-current">
          <strong>Replace {current}</strong>
          <Button variant="outline" size="xs" onClick={event => link('', event.detail === 0)}>Remove</Button>
        </div> : index < 0 && <p>Choose an equipped support above to replace it.</p>}
        {!group ? <p>Linking adds {skill.name} to Set {set}.</p>
          : group.selected !== true && <p>Editing supports selects {String(group.name ?? skill.name)} in Set {set}.</p>}
      </>}
    </div>
    {!blocked && (index >= 0 || term) && <div className="socket-results support-socket-results" key={query}>
      {compatible.slice(0, limit).map(({ gem, assessment, card }, row) =>
        <Fragment key={gem.id}>
          {compatible[row - 1]?.assessment.state !== assessment.state &&
            (row > 0 || assessment.state === 'recommended') &&
            <h3>{assessment.state === 'recommended' ? 'Recommended' : 'Other compatible supports'}</h3>}
          <article className="support-socket-choice">
            <SupportPreview group={previews} gem={gem} card={card} onInspect={onInspectSupport}
              expanded={Boolean(term) && compatible.length === 1}/>
            {index >= 0 && <button className="support-socket-link" type="button"
              aria-label={current ? `Replace ${current} with ${gem.name}` : `Add ${gem.name} to socket ${index + 1}`}
              title={current ? `Replace ${current} with ${gem.name}` : `Link to socket ${index + 1}`}
              onClick={event => link(gem.id, event.detail === 0)}>
              {current ? 'Swap' : 'Link'}
            </button>}
          </article>
        </Fragment>)}
      {compatible.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + 40)}>Load more supports</Button>}
      {!compatible.length && <p>{term ? 'No compatible matches. Try a different name, tag or effect.'
        : 'No further supports are confirmed compatible with this skill.'}</p>}
      {conflicts.length > 0 && <details className="socket-conflicts" open={Boolean(term)}>
        <summary>{conflicts.length} support{conflicts.length === 1 ? '' : 's'} not confirmed for this skill</summary>
        <p>Only supports confirmed compatible with this skill can be linked.</p>
        {conflicts.slice(0, limit).map(({ gem, assessment, card }) =>
          <SupportPreview key={gem.id} group={previews} gem={gem} card={card} onInspect={onInspectSupport}
            expanded={Boolean(term) && !compatible.length && conflicts.length === 1}
            conflict={{
              label: assessment.state === 'ineligible' ? 'Incompatible' : 'Unverified',
              reason: assessment.message || 'The skill and support rules do not allow this pairing.',
            }}/>)}
        {conflicts.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + 40)}>Load more excluded supports</Button>}
      </details>}
    </div>}
  </section>;
}
