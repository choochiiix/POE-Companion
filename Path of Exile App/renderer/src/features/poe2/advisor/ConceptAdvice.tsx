import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, ChevronDown, CircleAlert, Gem, Plus, RotateCcw, SearchIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { EffectText } from '../GemEffects';
import { useLab } from '../intelligence/lab';
import { getEquippedItem } from '../character-model';
import { grantOptions } from '../canvas/materialize-model';
import { activeProfile } from './profile';
import { checkLink } from './links';
import { prepareSkill } from './setup';
import { conceptPackages, removedEffects } from './concept-packages';
import {
  conceptPieces,
  rankConceptSupports,
  roleLabels,
  goalLabels,
  type ConceptSupport,
  type SupportGoal,
} from './concept-advice-model';
import type { Constraints } from './support-context';
import type { Build } from '../platform';
import type { Poe2ReferenceData, SkillRecord } from '../theory-data';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { Encounter, Profile } from './types';
import './concept-advice.css';

type Props = {
  build: Build;
  data: Poe2ReferenceData;
  skill: SkillRecord;
  pieces?: string[];
  onTry?: (supportIds: string[], next: SkillGroupSave, replaceId?: string) => void;
  profile?: Profile;
  limits?: Constraints;
  grant?: string;
  required?: string[];
  collapsed?: boolean;
  compact?: boolean;
  goal?: SupportGoal;
  onGoalChange?: (goal: SupportGoal) => void;
  onContextChange?: () => void;
  encounter?: Encounter;
  sandbox?: boolean;
};
const none: string[] = [];
const empty: Constraints = {};
const tabs = { fit: 'Suggestions', pairs: 'Pairs', conflicts: 'Conflicts', all: 'All supports' };
const statusLabel = {
  linked: 'Already linked',
  disabled: 'Linked · disabled',
  occupied: 'Needs a free socket',
  blocked: 'Incompatible',
  unverified: 'Needs review',
  eligible: 'Compatible',
};
const art = (gem: SkillRecord) => <Artwork name={gem.name} kind="support" src={gem.icon} />;
function Lines({ lines }: { lines: string[] }) {
  return lines.length ? (
    <ul>
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  ) : null;
}

function skillContext(
  build: Build,
  skill: SkillRecord,
  grantKey: string,
  groupId: string,
  required: string[],
  supports: SkillRecord[],
  types: string[],
  sandbox: boolean,
) {
  const groups = Array.isArray(build.poe2Skills) ? (build.poe2Skills as SkillGroupSave[]) : [];
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const matches = groups.filter((g) => g.skillId === skill.id && (g.weaponSet ?? 1) === set);
  const existing =
    matches.find((g) => g.groupId === groupId && groupId) ??
    matches.find((g) => g.selected) ??
    (matches.length === 1 ? matches[0] : undefined);
  const make = !matches.length;
  const prepared = make
    ? prepareSkill(groups, skill, set)
    : groups.map((g) => ((g.weaponSet ?? 1) === set ? { ...g, selected: g === existing } : g));
  let group = prepared?.find(
    (g) => g.selected && g.skillId === skill.id && (g.weaponSet ?? 1) === set,
  );
  if (!group || !prepared) return { matches, make };
  const grant = grantOptions(skill).find((row) => row.key === grantKey);
  if (make && grant)
    Object.assign(group, {
      skillDefinitionId: grant.definitionId,
      statSetId: grant.statSetId,
      skillPart: grant.part,
    });
  const draft: Build = { ...build, weaponSet: set, poe2Skills: prepared };
  const position = prepared.indexOf(group);
  let profile = activeProfile(skill, group, draft, sandbox ? 'sandbox' : 'character');
  const blocked: string[] = [];
  for (const id of required) {
    const support = supports.find((row) => row.id === id);
    if (!support) {
      blocked.push('Missing proposed link ' + id + '.');
      continue;
    }
    if (group.supports?.includes(id)) {
      if (group.supportMetadata?.[id]?.enabled === false)
        blocked.push(support.name + ' is disabled in this group.');
      continue;
    }
    const check = checkLink(profile, support, supports, types);
    if (!check.next) {
      blocked.push(support.name + ' · ' + check.reasons.join(' '));
      continue;
    }
    group = check.next;
    prepared[position] = group;
    profile = activeProfile(skill, group, draft, sandbox ? 'sandbox' : 'character');
  }
  if (blocked.length) profile = { ...profile, blocked: [...profile.blocked, ...blocked] };
  return { profile, matches, make };
}

function Row({ row, onTry, source, compact }: {
  row: ConceptSupport; onTry?: () => void; source: boolean; compact?: boolean;
}) {
  const { support, role, status, link } = row;
  const fit = status === 'eligible' && role !== 'conflict' && role !== 'other';
  const info =
    role === 'conflict'
      ? row.conflicts[0]
      : row.outcome ||
        row.inactive[0] ||
        (status === 'eligible'
          ? 'No positive effect established for this setup.'
          : status === 'linked' || status === 'disabled'
            ? row.lines[0]
            : link.reasons[0]);
  const evidence = fit ? row.evidence[0] : undefined;
  const warning = fit ? row.tradeoffs[0] : undefined;
  // A condition can also be a source line. Keep each line in its most specific section.
  const visible = new Set([evidence, warning, info]);
  const unique = (lines: string[]) => lines.filter(line => {
    if (!line || visible.has(line)) return false;
    visible.add(line);
    return true;
  });
  const conflicts = unique(row.conflicts);
  const inactive = unique(row.inactive);
  const conditions = unique([...row.conditional, ...row.tradeoffs]);
  const modifiers = unique(row.lines);
  const checks = status === 'disabled' || status === 'linked' ? [] : unique(link.reasons);
  const sections = [
    { title: 'Gem effects', lines: modifiers },
    { title: 'Conflicts', lines: conflicts, tone: 'ca-danger' },
    { title: 'Inactive or already covered', lines: inactive },
    { title: 'Conditions and trade-offs', lines: conditions, tone: 'ca-warn' },
    { title: 'Link checks', lines: checks },
  ];
  return (
    <article data-role={role} data-status={status}>
      {art(support)}
      <div className="ca-row">
        <header>
          <strong>{support.name}</strong>
          <small className="ca-role">
            {!fit ? statusLabel[status] : roleLabels[role]}
            {row.multiplier != null && <span className="ca-cost">{row.multiplier}% cost</span>}
          </small>
        </header>
        {(!compact || !evidence) && <p>{info}</p>}
        {evidence && (compact || evidence !== info) && <p className="ca-source"><EffectText text={evidence}/></p>}
        {warning && <p className="ca-warn ca-tradeoff">
          <CircleAlert size={14} aria-hidden="true"/><span><span className="sr-only">Trade-off: </span><EffectText text={warning}/></span>
        </p>}
        <details>
          <summary>
            {row.conditional.length || row.inactive.length
              ? 'Conditions and source'
              : compact ? (fit ? 'Why it works' : 'Source and checks') : 'View source and checks'}
          </summary>
          <div className="ca-detail ca-support-detail">
            <p className="ca-tier">
              {support.craftingLevel ? 'Tier ' + support.craftingLevel : 'Special · untiered'}
              {source ? ' · Listed by the skill source' : ''} · {statusLabel[status]}
            </p>
            {compact && evidence && info !== evidence && <p>{info}</p>}
            {sections.map(({ title, lines, tone }) => lines.length > 0 && (
              <div key={title} className={tone}>
                <b>{title}</b>
                <ul>{lines.map(line => <li key={line}><EffectText text={line}/></li>)}</ul>
              </div>
            ))}
            <small className="ca-record">Source ID <code>{support.id}</code></small>
          </div>
        </details>
      </div>
      {onTry && fit && (
        <Button variant="outline" size="sm" aria-label={'Try ' + support.name} onClick={onTry}>
          <Plus size={14} />
          Try
        </Button>
      )}
    </article>
  );
}

function GoalPicker({
  value,
  choose,
}: {
  value: SupportGoal;
  choose: (goal: SupportGoal) => void;
}) {
  return (
    <label>
      Intended payoff
      <SpringSelect
        aria-label="Intended payoff"
        value={value}
        onChange={(e) => choose(e.target.value as SupportGoal)}
      >
        {Object.entries(goalLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </SpringSelect>
    </label>
  );
}

function Advice({
  build,
  data,
  skill,
  pieces = none,
  onTry,
  profile: supplied,
  limits = empty,
  grant,
  required = none,
  goal: controlled,
  onGoalChange,
  onContextChange,
  encounter: captured,
  sandbox = false,
  collapsed,
  compact,
}: Props) {
  const lab = useLab();
  const encounter = captured ?? lab.encounter;
  const [localGoal, setGoal] = useState<SupportGoal>('infer');
  const goal = controlled ?? localGoal;
  const [tab, setTab] = useState<keyof typeof tabs>('fit');
  const [search, filter] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState('');
  const [limit, show] = useState(5);
  const [replace, swap] = useState('');
  const [part, setPart] = useState(grant ?? '');
  useEffect(() => setPart(grant ?? ''), [grant]);
  const [groupId, pick] = useState('');
  const sources = useMemo(() => conceptPieces(build, data, pieces), [build, data, pieces]);
  const missing = pieces.filter((id) => !sources.some((p) => p.id === id));
  const supports = useMemo(
    () => (data.skills?.gems ?? []).filter((g) => g.kind === 'support'),
    [data.skills],
  );
  const types = data.skills?.skillTypes ?? none;
  const setup = useMemo(
    () =>
      supplied
        ? { profile: supplied, make: false, matches: [] }
        : skillContext(build, skill, part, groupId, required, supports, types, sandbox),
    [supplied, build, skill, part, groupId, required, supports, types, sandbox],
  );
  const { profile } = setup;
  const linked = profile?.group.supports ?? none;
  const replaceId = linked.includes(replace) && !required.includes(replace) ? replace : undefined;
  const ranked = useMemo(
    () =>
      profile
        ? rankConceptSupports(profile, supports, types, encounter, {
            pieces: sources,
            requested: goal,
            limits,
            replaceId,
          })
        : undefined,
    [profile, supports, types, encounter, sources, goal, limits, replaceId],
  );
  const packages = useMemo(
    () =>
      ranked
        ? conceptPackages(
            ranked.context,
            supports,
            types,
            ranked.rows,
            replaceId,
            tab === 'pairs'
              ? { tree: data.tree, skills: data.skills, items: data.catalog }
              : undefined,
          )
        : [],
    [ranked, supports, types, replaceId, data, tab],
  );
  const grants = useMemo(() => grantOptions(skill), [skill]);
  const find = (id: string) => supports.find((s) => s.id === id)?.name ?? id;
  const groupControl = setup.matches.length > 1 && (
    <label>
      Active skill group
      <SpringSelect
        value={profile?.group.groupId ?? ''}
        onChange={(e) => {
          pick(e.target.value);
          swap('');
          onContextChange?.();
        }}
      >
        <option value="">Choose a group</option>
        {setup.matches.map((g, i) => (
          <option value={g.groupId} key={i} disabled={!g.groupId}>
            {(g.name ?? skill.name) + ' · ' + (i + 1)}
          </option>
        ))}
      </SpringSelect>
    </label>
  );
  if (!ranked || !profile)
    return (
      <section className="concept-advice">
        {groupControl || <p>Unable to create a skill group. Check the character’s group limit.</p>}
      </section>
    );
  const { context, rows, actionable, unresolved } = ranked;
  const blockers = [...new Set([...profile.blocked, ...context.blocked])];
  const set = profile.group.weaponSet ?? 1;
  const weapon = getEquippedItem(profile.draft, 'main-hand', set);
  const conflicts = rows
    .filter((row) => row.role === 'conflict' && row.status === 'eligible')
    .sort(
      (a, b) =>
        Number(!/Breaks this|Removes the required/.test(a.outcome)) -
          Number(!/Breaks this|Removes the required/.test(b.outcome)) ||
        a.support.name.localeCompare(b.support.name),
    );
  const counts = {
    fit: actionable.length,
    pairs: packages.length,
    conflicts: conflicts.length,
    all: rows.length,
  };
  const pool = tab === 'fit' ? actionable : tab === 'all' ? rows : conflicts;
  const term = search.trim().toLowerCase();
  const shown = pool.filter(
    (row) =>
      (!role || row.role === role) &&
      (!term || [row.support.name, ...row.lines].join(' ').toLowerCase().includes(term)),
  );
  const shortLabel = (label: string) =>
    [
      ...new Set(
        label
          .split(' · ')
          .map((x) => x.trim())
          .filter((x) => x && x !== skill.name),
      ),
    ].join(' · ') || label;
  const removed = removedEffects(context, supports, replaceId);
  const reset = () => {
    filter('');
    setRole('');
    show(5);
  };
  const quickSwap = compact && sandbox && !!onTry;
  const socket = linked.some((id) => !required.includes(id)) && (
    <label className={quickSwap ? 'ca-socket' : undefined}>
      Socket
      <SpringSelect
        aria-label="Support socket to replace"
        value={replaceId ?? ''}
        onChange={(e) => {
          swap(e.target.value);
          onContextChange?.();
        }}
      >
        <option value="">
          {linked.length >= 5 ? 'Choose a replacement' : 'Use a free socket'}
        </option>
        {linked
          .filter((id) => !required.includes(id))
          .map((id) => (
            <option key={id} value={id}>
              {'Replace ' + find(id)}
            </option>
          ))}
      </SpringSelect>
    </label>
  );
  return (
    <section className="concept-advice" data-compact={compact} aria-label="Support advice for this concept">
      <div className="ca-toolbar">
        <details className="ca-settings">
          <summary className="ca-head">
            <span>
              <strong>{goalLabels[context.goal]}</strong>
              <small>
                {[
                  weapon?.name ?? weapon?.itemClass,
                  sandbox ? undefined : 'Set ' + set,
                  (setup.make ? 'Preview level ' : 'Level ') + String(profile.group.level ?? '?'),
                  profile.statSet?.label
                    ? shortLabel(profile.statSet.label)
                    : 'Part ' + String(profile.group.skillPart ?? '?'),
                  context.profile.components.size
                    ? [...context.profile.components].join(' + ')
                    : sandbox ? undefined : 'Damage unresolved',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </span>
            <span>{compact ? 'Change goal' : 'Adjust'} <ChevronDown size={14} aria-hidden="true" /></span>
          </summary>
          <div className="ca-settings-controls">
            {!(collapsed && onGoalChange) && (
              <GoalPicker
                value={goal}
                choose={(value) => {
                  setGoal(value);
                  onGoalChange?.(value);
                  onContextChange?.();
                  reset();
                  setTab('fit');
                }}
              />
            )}
            {groupControl}
            {setup.make && grants.length > 1 && (
              <label>
                Preview part
                <SpringSelect
                  value={String(profile.definition?.id) + '|' + String(profile.statSet?.id)}
                  onChange={(e) => {
                    setPart(e.target.value);
                    onContextChange?.();
                  }}
                >
                  {grants.map((g) => (
                    <option value={g.key} key={g.key}>
                      {g.part} · {shortLabel(g.name)}
                    </option>
                  ))}
                </SpringSelect>
              </label>
            )}
            {!quickSwap && socket}
          </div>
          <details className="ca-context">
            <summary>
              {goal === 'infer' ? 'Why this goal' : 'Selected context'} · {skill.name} · {linked.length}
              /5 linked
            </summary>
            <div className="ca-detail">
              {setup.make && (
                <p>Preview uses the level 1, zero quality source row. No gem has been equipped.</p>
              )}
              <p>
                {profile.manual ? 'Self-used' : 'Manual use unresolved'} ·{' '}
                {profile.hit ? 'Hit' : profile.dot ? 'Damage over time' : 'Delivery unresolved'} · Enemy
                resistance {String(encounter.enemy)}% · {sandbox ? 'trial' : 'character'} penalty{' '}
                {encounter.penalty}%
              </p>
              {limits.encounter === 'boss' && (
                <p>
                  Boss focus affects which mechanics are useful. The Lab has no verified boss thresholds
                  for this target.
                </p>
              )}
              {goal === 'infer' && (
                <p>
                  {context.multi
                    ? 'The selected pieces grant alternate ailment contributions or reward overlapping ailments.'
                    : context.goal === 'direct-lightning'
                      ? 'This part has a Lightning hit component.'
                      : 'Based on the selected grant’s delivery and available damage components.'}
                </p>
              )}
              <Lines lines={[...new Set([...context.facts, ...profile.unknown, ...context.warnings])]} />
              {linked.length > 0 && (
                <p>
                  Links ·{' '}
                  {linked
                    .map(
                      (id) =>
                        find(id) +
                        (profile.group.supportMetadata?.[id]?.enabled === false
                          ? ' (disabled)'
                          : required.includes(id)
                            ? ' (proposed)'
                            : ''),
                    )
                    .join(' · ')}
                </p>
              )}
              {context.sources.map((source, i) => (
                <details key={i}>
                  <summary>{source.name}</summary>
                  <Lines lines={source.lines} />
                  <small>{source.id}</small>
                </details>
              ))}
              <p>
                New links use the exact level 1 support row at zero quality. Open sockets refer to
                standard group capacity. Verify unlocking, costs, reservation and uptime in a trial.
              </p>
            </div>
          </details>
        </details>
        {quickSwap && socket}
      </div>
      {!!missing.length && <p className="ca-warn">Missing sources · {missing.join(', ')}</p>}
      {!!data.issues.length && <details className="ca-source-issues">
        <summary>Catalog notes · {data.issues.length}</summary>
        <ul>{data.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
      </details>}
      {blockers.length > 0 && (
        <p className="ca-danger" role="status">
          {blockers.join(' ')}
        </p>
      )}
      {unresolved.length > 0 && (
        <div className="ca-warn" role="status">
          <strong>
            Check {unresolved.map((link) => link.name).join(', ')} before adding a link.
          </strong>
          <p>
            {unresolved.some((link) => link.missing)
              ? 'A linked gem is missing from this catalog.'
              : 'An enabled support needs a verified level, quality and source part. Review its settings in Skills.'}
          </p>
          {unresolved.length === 1 && !required.includes(unresolved[0]!.id) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                swap(unresolved[0]!.id);
                onContextChange?.();
                setTab('fit');
                reset();
              }}
            >
              Explore replacing {unresolved[0]!.name}
            </Button>
          )}
        </div>
      )}
      {removed.length > 0 && (
        <details open className="ca-warn">
          <summary>Lost on replacement</summary>
          <Lines lines={removed} />
        </details>
      )}
      {context.multi && !blockers.length && (
        <p
          className={context.missingInput || !context.playerHit ? 'ca-warn' : 'ca-reason'}
          role="status"
        >
          {!context.playerHit ? (
            'Choose a part with a player hit to check ailment contributions.'
          ) : context.missingInput ? (
            'No Chaos hit yet. Add Chaos damage, then check which ailments it can inflict.'
          ) : context.goal === 'chaos-ailments' && !context.route.size ? (
            'Your hit includes Chaos. It still needs a way to contribute to an elemental ailment.'
          ) : (
            <>
              {context.facts[0]}{' '}
              {limits.encounter === 'boss'
                ? 'Boss thresholds and overlap need testing.'
                : 'Contribution alone does not establish uptime.'}
            </>
          )}
        </p>
      )}
      <div className="ca-filters">
        <SpringSelect aria-label="Support results" value={tab} onChange={event => {
          setTab(event.target.value as keyof typeof tabs);
          reset();
        }}>
          {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key => (
            <option key={key} value={key}>{tabs[key]} · {counts[key]}</option>
          ))}
        </SpringSelect>
        {tab !== 'conflicts' && tab !== 'pairs' && (
          <>
            <div className="ca-search">
              <SearchIcon size={15} aria-hidden="true" />
              <Input
                ref={searchInput}
                type="search"
                aria-label="Search support advice"
                placeholder="Find a gem or effect…"
                value={search}
                onChange={(e) => {
                  filter(e.target.value);
                  show(5);
                }}
              />
            </div>
            <SpringSelect
              aria-label="Support role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                show(5);
              }}
            >
              <option value="">All roles</option>
              {Object.entries(roleLabels).map(
                ([key, label]) =>
                  pool.some((row) => row.role === key) && (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
              )}
            </SpringSelect>
          </>
        )}
      </div>
      <p className="sr-only" role="status">
        {tab === 'pairs' ? packages.length + ' checked pairs' : shown.length + ' results'}
      </p>
      {tab === 'pairs' ? (
        <div className="ca-rows">
          {packages.map((pack) => (
            <article key={pack.supportIds.join('|')} data-role="pair">
              <span className="ca-pair">
                {pack.rows.map((row) => (
                  <span key={row.support.id}>{art(row.support)}</span>
                ))}
              </span>
              <div className="ca-row">
                <strong>{pack.rows.map((row) => row.support.name).join(' + ')}</strong>
                <p>{pack.explanation}</p>
                <ul className="ca-pair-effects">
                  {pack.rows.map((row) => (
                    <li key={row.support.id}>
                      <span>{roleLabels[row.role]}</span>
                      <b>{row.support.name}</b> · {row.outcome}
                    </li>
                  ))}
                </ul>
                <p className="ca-source">{pack.socketCost}</p>
                {pack.blocked.length > 0 && <p className="ca-danger">{pack.blocked.join(' ')}</p>}
                <details>
                  <summary>Combined checks and costs</summary>
                  <Lines lines={pack.rows.flatMap((row) => row.evidence)} />
                  <Lines lines={[...pack.costs, ...pack.conditions]} />
                </details>
              </div>
              {onTry && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!pack.blocked.length}
                  onClick={() => onTry(pack.supportIds, pack.next, replaceId)}
                >
                  <Plus size={14} />
                  Try pair
                </Button>
              )}
            </article>
          ))}
          {!packages.length && (
            <p>
              No checked pair supplies a missing input for this goal within the available sockets.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="ca-rows">
            {shown.slice(0, limit).map((row) => (
              <Row
                key={row.support.id}
                row={row}
                compact={compact}
                source={skill.recommendedSupportIds.includes(row.support.id)}
                onTry={
                  onTry && row.link.next
                    ? () => onTry([row.support.id], row.link.next!, replaceId)
                    : undefined
                }
              />
            ))}
            {!shown.length && (
              <div className="ca-empty" role="status">
                {search || role
                  ? 'No results match those filters.'
                  : unresolved.length
                    ? 'New links are paused until the current group can be checked.'
                    : limits.sockets === 0 && !replaceId
                      ? 'Your socket budget leaves no space for an extra link.'
                      : linked.length >= 5 && !replaceId
                        ? 'All five sockets are occupied. Choose an existing support to replace.'
                        : tab === 'conflicts'
                          ? 'No checked link breaks this concept. See All supports for incompatible grants.'
                          : sandbox ? 'No matches for this goal. Try All supports or change the skill part.' : 'No matching contributions for this setup. Check the selected weapon, part, goal and socket limits.'}
                {(search || role) && (
                  <Button size="sm" variant="outline" onClick={() => {
                    reset();
                    searchInput.current?.focus();
                  }}>
                    <RotateCcw size={14} /> Reset filters
                  </Button>
                )}
              </div>
            )}
          </div>
          {shown.length > limit && (
            <Button size="sm" variant="ghost" onClick={() => show(limit + 10)}>
              Show more · {shown.length - limit} remaining
              <ChevronDown size={14} />
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export function ConceptAdvice(props: Props) {
  const [expanded, open] = useState(false);
  if (!props.collapsed) return <Advice {...props} />;
  return (
    <div className="ca-fold">
      <div className="ca-shared">
        {props.onGoalChange && (
          <GoalPicker value={props.goal ?? 'infer'} choose={props.onGoalChange} />
        )}
        <Button
          variant="outline"
          size="sm"
          aria-expanded={expanded}
          onClick={() => open(!expanded)}
        >
          <Gem size={15} />
          Concept advice and support pairs{' '}
          {expanded ? <ChevronDown size={15} /> : <ArrowRight size={15} />}
        </Button>
      </div>
      {expanded && <Advice key={props.goal} {...props} />}
    </div>
  );
}
