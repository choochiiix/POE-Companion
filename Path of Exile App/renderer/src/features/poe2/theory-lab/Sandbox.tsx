import { GemPreview } from './GemPreview';
import { PassiveArt } from '../canvas/SourceCard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  Check,
  CloseIcon,
  ItemLibraryIcon,
  Plus,
  Redo2,
  RotateCcw,
  SkillTreeIcon,
  SkillsIcon,
  Target,
  ArrowUp,
  ChevronRight,
  Undo2,
  Workflow,
} from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { clean } from '../advisor/concept-sources';
import { ConceptAdvice } from '../advisor/ConceptAdvice';
import { arrange } from '../canvas/layout';
import { sendDiagram } from '../canvas/send';
import type { CardRef } from '../canvas/types';
import { pairingConflict } from '../interactions';
import type { PoE2SkillGroup } from '../skills-types';
import type {
  ItemRecord,
  Poe2ReferenceData,
  SkillRecord,
  TheoryRelation,
  TreeNode,
} from '../theory-data';
import { PassiveMap } from './PassiveMap';
import { SkillContext } from './SkillContext';
import { SupportTrial } from './SupportTrial';
import { analyzeSupports } from './support-analysis';
import { neutralEncounter, pickLimit, type SandboxPlan } from './useSandbox';
import './experiment.css';
import './sandbox.css';

const tabs = [
  ['Advisor', Target],
  ['Links', SkillsIcon],
  ['Passives', SkillTreeIcon],
  ['Uniques', ItemLibraryIcon],
] as const;

export type SandboxTab = (typeof tabs)[number][0];

type Props = {
  tab: SandboxTab;
  socket?: number;
  onTab: (tab: SandboxTab) => void;
  plan: SandboxPlan;
  data: Poe2ReferenceData;
  supports: SkillRecord[];
  items: ItemRecord[];
  nodes: TreeNode[];
  relations: TheoryRelation[];
  onNode: (node: TreeNode) => void;
  onItem: (item: ItemRecord) => void;
};

function PassiveIdeas({ plan, data, nodes, relations, onNode }: Props) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('matches');
  const [id, select] = useState('');
  const evidence = useMemo(
    () =>
      new Map(
        relations
          .filter((row) => row.kind === 'skill-passive' || row.kind === 'skill-ascendancy')
          .map((row) => [row.targetId, row]),
      ),
    [relations],
  );
  const all = scope === 'all' || !evidence.size;
  const needle = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      nodes
        .filter((node) => {
          if (scope === 'major' && !node.isNotable && !node.isKeystone) return false;
          if (scope === 'main' && node.ascendancyId) return false;
          if (scope === 'ascendancy' && !node.ascendancyId) return false;
          if (!node.name || node.type === 'masteryMarker' || (!all && !evidence.has(node.id)))
            return false;
          if (
            !evidence.has(node.id) &&
            !node.isKeystone &&
            !node.isNotable &&
            !node.ascendancyId &&
            !node.stats?.length
          )
            return false;
          return (
            !needle ||
            [
              node.name,
              node.ascendancyName,
              ...(node.stats ?? []).map(clean),
              evidence.get(node.id)?.explanation,
            ]
              .join(' ')
              .toLowerCase()
              .includes(needle)
          );
        })
        .sort(
          (a, b) =>
            Number(evidence.has(b.id)) - Number(evidence.has(a.id)) ||
            Number(!!(b.isNotable || b.isKeystone)) - Number(!!(a.isNotable || a.isKeystone)) ||
            (a.name ?? '').localeCompare(b.name ?? ''),
        ),
    [nodes, evidence, all, needle, scope],
  );
  const ids = useMemo(() => results.map((node) => node.id), [results]);
  const highlights = useMemo(
    () => (all && !needle ? [...evidence.keys()] : ids),
    [all, needle, ids, evidence],
  );
  const pins = useMemo(
    () => plan.picks.filter((pick) => pick.kind === 'passive').map((pick) => pick.sourceId),
    [plan.picks],
  );
  const node = results.find((row) => row.id === id) ?? results[0];
  const relation = node && evidence.get(node.id);
  const added = !!node && pins.includes(node.id);
  return (
    <PassiveMap
      tree={data.tree}
      skill={plan.skill.name}
      ids={ids}
      highlights={highlights}
      pins={pins}
      selected={node?.id}
      onSelect={select}
      controls={
        <div className="passive-filters">
          <Input
            type="search"
            aria-label="Search passives"
            placeholder="Name or effect"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              select('');
            }}
          />
          <Select
            aria-label="Passive highlights"
            value={all ? 'all' : scope}
            onChange={(event) => {
              setScope(event.target.value);
              select('');
            }}
          >
            <option value="matches" disabled={!evidence.size}>
              Matches · {evidence.size}
            </option>
            <option value="main" disabled={!evidence.size}>
              Main tree
            </option>
            <option value="major" disabled={!evidence.size}>
              Notables &amp; keystones
            </option>
            <option value="ascendancy" disabled={!evidence.size}>
              Ascendancies
            </option>
            <option value="all">All nodes</option>
          </Select>
        </div>
      }
    >
      {!evidence.size && <small>No direct matches. Search the full tree by name or effect.</small>}
      {node && (
        <article className="passive-detail" aria-label="Selected passive">
          <div aria-live="polite">
            <small>
              {node.ascendancyName ||
                (node.isKeystone ? 'Keystone' : node.isNotable ? 'Notable' : 'Passive')}
            </small>
            <h3>{node.name}</h3>
            {node.stats?.map((line, i) => (
              <p key={i}>{clean(line)}</p>
            ))}
            {relation && (
              <details>
                <summary>Why it matches</summary>
                <p>{relation.explanation}</p>
                {relation.conditions.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </details>
            )}
            <Button variant="ghost" size="sm" onClick={() => onNode(node)}>
              Inspect on Skill tree
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={added}
            aria-label={(added ? 'Remove ' : 'Shortlist ') + node.name}
            disabled={!added && plan.picks.length >= pickLimit}
            onClick={() =>
              plan.togglePick({ kind: 'passive', sourceId: node.id, title: node.name || node.id })
            }
          >
            {added ? <Check size={14} /> : <Plus size={14} />}
            {added ? 'Added' : 'Shortlist'}
          </Button>
        </article>
      )}
    </PassiveMap>
  );
}

function UniqueIdeas({ plan, items, relations, onItem }: Props) {
  const [search, filter] = useState('');
  const [all, showAll] = useState(false);
  const [limit, more] = useState(12);
  const choices = useMemo(() => {
    const evidence = new Map(
      relations.filter((row) => row.kind === 'skill-item').map((row) => [row.targetId, row]),
    );
    return items
      .map((item) => {
        const title = item.name || item.id;
        const pick: CardRef = { kind: 'unique', sourceId: item.id, title };
        const category = item.baseType || item.itemClass;
        const lines = [...(item.implicit ?? []), ...(item.explicit ?? [])].map(
          (mod) => mod.text || mod.name || '',
        );
        const relation = evidence.get(item.id);
        const conflict = pairingConflict(plan.skill, item);
        const text = [title, category, ...lines, relation?.explanation].join(' ').toLowerCase();
        return { item, pick, category, lines, relation, text, conflict };
      })
      .sort(
        (a, b) =>
          Number(!!b.relation) - Number(!!a.relation) ||
          Number(!!a.conflict) - Number(!!b.conflict) ||
          a.pick.title.localeCompare(b.pick.title),
      );
  }, [items, relations, plan.skill]);
  const count = choices.filter((c) => c.relation).length;
  const needle = search.trim().toLowerCase();
  const results = choices.filter(
    (c) => (all || !count || c.relation) && (!needle || c.text.includes(needle)),
  );
  return (
    <section className="sandbox-ideas" aria-label={'Uniques for ' + plan.skill.name}>
      <div className="sandbox-filters">
        <Input
          type="search"
          aria-label="Search uniques"
          placeholder="Name or effect"
          value={search}
          onChange={(e) => {
            filter(e.target.value);
            more(12);
          }}
        />
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!all && !!count}
          disabled={!count}
          onClick={() => {
            showAll(false);
            more(12);
          }}
        >
          Matches · {count}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={all || !count}
          onClick={() => {
            showAll(true);
            more(12);
          }}
        >
          All · {choices.length}
        </Button>
      </div>
      {!count && <small>No direct matches. Browse the full catalog.</small>}
      {!results.length && (
        <p role="status">
          No matches.{' '}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              showAll(true);
              filter('');
            }}
          >
            Show all
          </Button>
        </p>
      )}
      {results.slice(0, limit).map(({ item, pick, category, relation, lines, conflict }) => {
        const added = plan.picks.some((p) => p.kind === pick.kind && p.sourceId === pick.sourceId);
        return (
          <article key={pick.sourceId}>
            <Artwork kind="item" name={pick.title} src={item.icon} />
            <div>
              <small>{category}</small>
              <h3>{pick.title}</h3>
              <p>{relation?.explanation.replace(pick.title + ' · ', '') ?? lines[0]}</p>
              {conflict && <p className="trial-warning">Weapon conflict · {conflict}</p>}
              <details>
                <summary>Effects and conditions</summary>
                {lines.map((line, index) => (
                  <p key={index}>{line}</p>
                ))}
                {relation?.conditions.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <Button size="sm" variant="outline" onClick={() => onItem(item)}>
                  Inspect in Item library
                </Button>
              </details>
            </div>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={added}
              aria-label={(added ? 'Remove ' : 'Shortlist ') + pick.title}
              disabled={!added && plan.picks.length >= pickLimit}
              onClick={() => plan.togglePick(pick)}
            >
              {added ? <Check size={14} /> : <Plus size={14} />}
              {added ? 'Added' : 'Shortlist'}
            </Button>
          </article>
        );
      })}
      {results.length > limit && (
        <Button variant="outline" onClick={() => more(limit + 12)}>
          Show more · {results.length - limit} remaining
        </Button>
      )}
    </section>
  );
}

function board(plan: SandboxPlan, supports: SkillRecord[]) {
  const cards: CardRef[] = [
    {
      kind: 'skill',
      sourceId: plan.skill.id,
      title: plan.skill.name,
      note: 'Gem level ' + plan.group.level + ' · Quality ' + plan.group.quality + '%',
    },
    ...(plan.group.supports ?? []).map((id) => ({
      kind: 'support' as const,
      sourceId: id,
      title: supports.find((s) => s.id === id)?.name ?? id,
    })),
    ...plan.picks,
  ];
  const nodes = cards.map((card, i) => ({ ...card, id: 'idea-' + i, x: 0, y: 0 }));
  const edges = nodes.slice(1).map((n) => ({
    from: nodes[0].id,
    to: n.id,
    label: n.kind === 'support' ? 'Link' : 'Consider',
  }));
  sendDiagram(arrange({ nodes, edges }), plan.skill.name + ' · Sandbox');
}

function Shortlist({ plan, items, nodes, relations, onTab }: Props) {
  const { picks } = plan;
  const passives = relations.filter(row => row.kind === 'skill-passive' || row.kind === 'skill-ascendancy');
  const uniques = relations.filter(row => row.kind === 'skill-item');
  const views = [
    { tab: 'Passives', count: passives.length, Icon: SkillTreeIcon },
    { tab: 'Uniques', count: uniques.length, Icon: ItemLibraryIcon },
  ] as const;
  return <div className="plan-picks">
    <h3>Shortlist · {picks.length} / {pickLimit}</h3>
    {picks.map(pick => {
      const node = pick.kind === 'passive' && nodes.find(row => row.id === pick.sourceId);
      const item = pick.kind === 'unique' && items.find(row => row.id === pick.sourceId);
      return <div className="plan-pick" key={pick.kind + pick.sourceId}>
        {node ? <PassiveArt node={node}/> : <Artwork kind="item" name={pick.title} src={item ? item.icon : undefined}/>}
        <span>{pick.title}<small>{node ? node.ascendancyName || 'Passive' : item && item.baseType || 'Unique'}</small></span>
        <Button size="icon-sm" variant="ghost" aria-label={'Remove ' + pick.title + ' from shortlist'}
          onClick={() => plan.togglePick(pick)}><CloseIcon size={14}/></Button>
      </div>;
    })}
    {!!picks.length && <small>Select a source in Advisor to check its effects.</small>}
    <div className="plan-shortcuts">
      {views.map(({ tab, count, Icon }) => <button key={tab} type="button" onClick={event => {
        const sandbox = event.currentTarget.closest('.sandbox');
        onTab(tab);
        requestAnimationFrame(() => {
          const control = sandbox?.querySelector<HTMLButtonElement>('.trial-options nav [aria-pressed=true]');
          control?.focus({ preventScroll: true });
          control?.scrollIntoView({ block: 'nearest' });
        });
      }}><Icon size={15}/>Browse {tab.toLowerCase()}<span>{count}</span><ChevronRight size={13}/></button>)}
    </div>
  </div>;
}

export function Sandbox(props: Props) {
  const { plan, data, supports, tab, socket, onTab } = props;
  const { skill, group, profile, picks } = plan;
  const [notice, inform] = useState('');
  const tools = useRef<HTMLElement>(null);
  const planRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (tab === 'Links' && socket) tools.current?.querySelector<HTMLInputElement>('.support-trial-search input')?.focus();
  }, [socket, tab]);
  const rows = useMemo(
    () =>
      tab === 'Links'
        ? analyzeSupports(
            skill,
            supports,
            data.skills?.skillTypes ?? [],
            group.supports ?? [],
            group as PoE2SkillGroup,
          )
        : [],
    [tab, skill, supports, data.skills, group],
  );
  function toggle(id: string) {
    const remove = group.supports?.includes(id);
    const error = plan.toggleLink(id, remove ? undefined : socket);
    inform(error);
    if (!error && !remove && socket) onTab('Links');
  }
  return (
    <section className="theory-trial sandbox" aria-label="Skill sandbox">
      {notice && <p className="trial-warning" role="status">{notice}</p>}
      <div className="trial-body">
        <section className="trial-options" ref={tools}>
          <nav aria-label="Experiment inputs">
            {tabs.map(([name, Icon]) =>
              <Button key={name} size="sm" variant="ghost" aria-pressed={tab === name}
                onClick={() => { onTab(name); inform(''); }}>
                <Icon size={15}/> {name}
              </Button>)}
            <Button className="sandbox-jump" variant="ghost" size="sm"
              onClick={() => { planRef.current?.focus(); planRef.current?.scrollIntoView({ block: 'start' }); }}>
              Plan · {picks.length}
            </Button>
          </nav>
          {socket && tab === 'Links' && <div className="socket-intent" role="status">
            Choose a support for socket {socket}
            <Button size="sm" variant="ghost" onClick={() => onTab('Links')}>Cancel</Button>
          </div>}
          {tab === 'Advisor' && plan.options.length > 0 && (
            <label className="sandbox-focus">
              Consider for advice
              <Select
                aria-label="Consider for advice"
                value={plan.pieces[0] ?? ''}
                onChange={(event) => plan.change({ focus: event.target.value || undefined })}
              >
                <option value="">Skill and links only</option>
                {plan.options.map((row) => (
                  <option value={row.id} key={row.id}>
                    {row.name}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {tab === 'Advisor' ? (
            <ConceptAdvice
              compact sandbox
              pieces={plan.pieces}
              encounter={neutralEncounter}
              profile={profile}
              skill={skill}
              data={data}
              build={plan.draft}
              onTry={(_, next) => plan.change({ group: next })}
            />
          ) : tab === 'Links' ? (
            <SupportTrial rows={rows} onToggle={toggle} />
          ) : tab === 'Passives' ? (
            <PassiveIdeas {...props} />
          ) : (
            <UniqueIdeas {...props} />
          )}
        </section>
        <aside id="sandbox-plan" ref={planRef} tabIndex={-1} className="sandbox-plan">
          <header className="plan-title">
            <div>
              <strong>{skill.name} · Plan</strong>
              <small>Gem level {group.level} · {group.quality}% quality</small>
            </div>
            {(plan.canUndo || plan.canRedo) && <div className="plan-history">
              <Button variant="ghost" size="icon-sm" aria-label="Undo sandbox change" title="Undo"
                disabled={!plan.canUndo} onClick={() => { plan.move(-1); inform(''); }}>
                <Undo2 size={15}/>
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Redo sandbox change" title="Redo"
                disabled={!plan.canRedo} onClick={() => { plan.move(1); inform(''); }}>
                <Redo2 size={15}/>
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Reset sandbox plan" title="Reset plan"
                disabled={!plan.canUndo} onClick={() => { plan.reset(); inform(''); }}>
                <RotateCcw size={14}/>
              </Button>
            </div>}
            <Button className="sandbox-jump" size="icon-sm" variant="ghost" aria-label="Back to experiment"
              onClick={() => tools.current?.querySelector<HTMLButtonElement>('nav [aria-pressed=true]')?.focus()}>
              <ArrowUp size={16}/>
            </Button>
          </header>
          <SkillContext skill={skill} group={group}
            onStage={next => { plan.change({ group: next }); inform(''); }}/>
          <GemPreview key={JSON.stringify([profile.definition?.id, profile.statSet?.id, group.level])} plan={plan}/>
          <Shortlist {...props}/>
          <footer>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              try {
                board(plan, supports);
              } catch (error) {
                inform(String(error));
              }
            }}
          >
            <Workflow size={15} />
            Open plan in Canvas
          </Button>
          <small>Sandbox plans last until reload.</small>
          </footer>
        </aside>
      </div>
    </section>
  );
}
