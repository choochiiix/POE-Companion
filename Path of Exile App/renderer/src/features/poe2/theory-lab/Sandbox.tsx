import { ActionMenu } from '@/components/ui/action-menu';
import { useMemo, useState } from 'react';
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
  Sparkles,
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
import { supportSockets } from '../skills-model';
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
  ['Advisor', Sparkles],
  ['Links', SkillsIcon],
  ['Passives', SkillTreeIcon],
  ['Uniques', ItemLibraryIcon],
] as const;

type Props = {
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

export function Sandbox(props: Props) {
  const { plan, data, supports } = props;
  const { skill, group, profile, picks } = plan;
  const [tab, choose] = useState<(typeof tabs)[number][0]>('Advisor');
  const [notice, inform] = useState('');
  const slots = supportSockets(group.supports ?? [], group.supportMetadata);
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
  const toggle = (id: string) => inform(plan.toggleLink(id));
  return (
    <section className="theory-trial sandbox" aria-label="Skill sandbox">
      <div className="trial-top">
        <div className="trial-links">
          <span className="trial-set">
            Links<small>{group.supports?.length ?? 0} / 5</small>
          </span>
          {slots.map((id, i) => {
            const gem = supports.find((s) => s.id === id);
            return (
              <button
                type="button"
                key={i}
                className="trial-socket"
                aria-label={gem ? 'Remove ' + gem.name : 'Browse supports · socket ' + (i + 1)}
                title={gem ? 'Remove ' + gem.name : 'Browse supports'}
                onClick={() => (gem ? toggle(id) : choose('Links'))}
              >
                {gem ? (
                  <>
                    <Artwork kind="support" name={gem.name} src={gem.icon} />
                    <CloseIcon size={13} />
                  </>
                ) : (
                  i + 1
                )}
              </button>
            );
          })}
        </div>
        <div className="trial-toolbar">
          <Button
            className="sandbox-jump"
            variant="outline"
            size="sm"
            onClick={() => document.getElementById('sandbox-plan')?.focus()}
          >
            Plan · {picks.length}
          </Button>
          {(plan.canUndo || plan.canRedo) && <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Undo sandbox change"
              disabled={!plan.canUndo}
              onClick={() => {
                plan.move(-1);
                inform('');
              }}
            >
              <Undo2 size={16} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Redo sandbox change"
              disabled={!plan.canRedo}
              onClick={() => {
                plan.move(1);
                inform('');
              }}
            >
              <Redo2 size={16} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!plan.canUndo}
              onClick={() => {
                plan.reset();
                inform('');
              }}
            >
              <RotateCcw size={14} />
              Reset
            </Button>
          </>}
        </div>
      </div>
      <SkillContext
        skill={skill}
        group={group}
        onStage={(next) => {
          plan.change({ group: next });
          inform('');
        }}
      />
      {notice && (
        <p className="trial-warning" role="status">
          {notice}
        </p>
      )}
      <div className="trial-body">
        <div className="trial-options">
          <nav aria-label="Experiment inputs">
            <Button size="sm" variant="ghost" aria-pressed={tab === 'Advisor'}
              onClick={() => { choose('Advisor'); inform(''); }}>
              <Sparkles size={15} /> Advisor
            </Button>
            <ActionMenu label="Explore" selected={tab === 'Advisor' ? undefined : tab}
              actions={tabs.filter(([name]) => name !== 'Advisor').map(([name, Icon]) => ({
                label: name, icon: <Icon size={15}/>, onSelect: () => { choose(name); inform(''); },
              }))} />
          </nav>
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
              sandbox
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
        </div>
        <aside id="sandbox-plan" tabIndex={-1} className="trial-save sandbox-plan">
          <strong>{skill.name} · Plan</strong>
          <small>
            Gem level {group.level} · {group.quality}% quality
          </small>
          {skill.card?.weapons && <p>Weapon options · {skill.card.weapons}</p>}
          {group.supports?.map((id) => (
            <button key={id} onClick={() => toggle(id)}>
              <SkillsIcon size={15} />
              {supports.find((s) => s.id === id)?.name}
              <CloseIcon size={14} />
            </button>
          ))}
          <h3>
            Shortlist · {picks.length} / {pickLimit}
          </h3>
          {picks.length ? (
            <small>Choose a matching source in Advisor to consider its effects.</small>
          ) : (
            <small>Shortlist passives and uniques from any class.</small>
          )}
          {picks.map((pick) => (
            <button
              key={pick.kind + pick.sourceId}
              aria-label={'Remove ' + pick.title + ' from shortlist'}
              onClick={() => plan.togglePick(pick)}
            >
              {pick.kind === 'unique' ? <ItemLibraryIcon size={15} /> : <SkillTreeIcon size={15} />}
              {pick.title}
              <CloseIcon size={14} />
            </button>
          ))}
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
        </aside>
      </div>
    </section>
  );
}
