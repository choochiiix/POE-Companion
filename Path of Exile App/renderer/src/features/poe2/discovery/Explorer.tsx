import { playable } from './build-around/eligible';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ArrowRight,
  CircleAlert,
  Compass,
  Flame,
  Shield,
  Sparkles,
  Waypoints,
  Zap,
} from '@/components/ui/icons';
import { Select } from '@/components/ui/select';
import { forgetReferenceSlice, readReferenceSlice } from '../theory-data';
import {
  developmentReference,
  normalization,
} from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import {
  indexing,
  inputs,
  unique,
} from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { cooperatively } from '../../../../../calculation-engine/poe2/discovery/work.ts';
import { searchStates } from '../../../../../calculation-engine/poe2/discovery/search.ts';
import { findIdeaPool } from '../../../../../calculation-engine/poe2/discovery/ideas.ts';
import { Coverage } from './Coverage';
import { CatalogChanges } from './CatalogChanges';
import {
  lookup,
  parseQuestion,
  prepareLookup,
} from '../../../../../calculation-engine/poe2/discovery/phrasing.ts';
import type {
  Entity,
  Index,
  Query,
  Report,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import type { Build } from '../platform';
import { useLab } from '../intelligence/lab';
import type { Poe2ReferenceData } from '../theory-data';
import { BoardTransfer } from './BoardTransfer';
import { ConceptLibrary } from './ConceptLibrary';
import { conceptStorageKey, readConceptStore, type SavedQuery } from './concept-store';
import { QuestionBar } from './QuestionBar';
import { Limits } from './Limits';
import { PieceArt, SourceSheet, type SourceActions } from './SourceSheet';
import { Comparison, Result, ResultList } from './Result';
import { TrialSheet } from './TrialSheet';
import {
  canAssume,
  canAssumeFor,
  contextualIndex,
  currentEntity,
  changeScope,
  emptyQuestion,
  goals,
  intents,
  modes,
  modifyOptions,
  questionContext,
  saveSelection,
  selectedBranch,
  withoutSelection,
} from './explorer-model';
import './explorer.css';

type Props = {
  data: Poe2ReferenceData;
  build: Build;
  active: boolean;
  start: { id?: string; free: boolean };
  onScope: (free: boolean) => void;
  onBuild: (start: { kind: 'skill' | 'unique'; id: string }, excluded: ReadonlySet<string>) => void;
  onRetry: () => void;
  onSkill: (id: string) => void;
  onNode: (id: string) => void;
};
type Sheet =
  'options' | 'trial' | 'advice' | 'compare' | 'library' | 'boards' | 'reference' | 'changes';
const titles: Record<Sheet, string> = {
  options: 'Goals & limits',
  trial: 'Isolated experiment',
  advice: 'Support choices',
  compare: 'Compare connections',
  changes: 'Catalog changes',
  library: 'Saved concepts',
  boards: 'Connection boards',
  reference: 'Inspect source',
};
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
let previous: { data: Poe2ReferenceData; index: Index } | undefined;
const same = (a: Poe2ReferenceData, b: Poe2ReferenceData) =>
  a.catalog === b.catalog && a.tree === b.tree && a.skills === b.skills && a.theory === b.theory;
function useIndex(data: Poe2ReferenceData) {
  const [value, set] = useState<{ data: Poe2ReferenceData; index?: Index; error?: string }>();
  useEffect(() => {
    const task = new AbortController();
    const { signal } = task;
    async function load() {
      if (previous && same(previous.data, data) && !previous.index.issues.length) {
        set({ data, index: previous.index });
        return;
      }
      const [augments, character] = await Promise.all([
        readReferenceSlice('/poe2/augments/index.json'),
        readReferenceSlice('/poe2/character/classes.json'),
      ]);
      if (signal.aborted) return;
      await pause();
      if (signal.aborted) return;
      const catalog = await cooperatively(normalization({ ...data, augments, character }), signal);
      await pause();
      if (signal.aborted) return;
      const index = await cooperatively(indexing(catalog), signal);
      if (signal.aborted) return;
      if (!index.rules.length) {
        [data.catalog, data.skills, data.tree, data.theory, character, augments].forEach(
          forgetReferenceSlice,
        );
        throw Error(
          index.issues.find((issue) => issue.startsWith('Incompatible game patches')) ??
            'No mechanics could be indexed. Check the local game references and retry.',
        );
      }
      await cooperatively(prepareLookup(index), signal);
      if (signal.aborted) return;
      previous = { data, index };
      set(previous);
    }
    load().catch((reason) => {
      if (!signal.aborted)
        set({
          data,
          error: reason instanceof Error ? reason.message : 'Unable to index these snapshots.',
        });
    });
    return () => task.abort();
  }, [data]);
  return value;
}

function chooseMode(index: Index, entity: Entity): Query['mode'] {
  const rules = index.byEntity.get(entity.id) ?? [];
  if (rules.some((r) => r.count)) return 'backward';
  if (rules.some((r) => r.family === 'drawback')) return 'solve';
  if (rules.some((r) => r.effect === 'triggers' && r.needs?.includes('event:heavy-stun')))
    return 'backward';
  return 'forward';
}
function onRecord(index: Index, state: SavedQuery, e: Entity, swap?: string) {
  const replaced = state.seeds.filter(
    (id) =>
      id !== swap &&
      !(index.byId.get(id)?.rawId === e.rawId && index.byId.get(id)?.kind === e.kind),
  );
  const mode = replaced.length
    ? 'connect'
    : state.goal
      ? state.mode
      : (chooseMode(index, e) ?? 'forward');
  const next = modifyOptions(
    {
      ...state,
      seeds: [...replaced, e.id],
      mode,
      exclude: state.exclude.filter((id) => id !== e.id),
      question: '',
    },
    { remove: undefined, scan: undefined, clause: undefined },
  );
  if (e.kind === 'class' || e.kind === 'ascendancy')
    return modifyOptions(
      { ...next, seeds: replaced, free: true },
      { className: e.className, ascendancy: e.ascendancy },
    );
  return next;
}

function DrawbackSources({
  index,
  question,
  select,
  clear,
}: {
  index: Index;
  question: SavedQuery;
  select: (e: Entity) => void;
  clear: () => void;
}) {
  const causes = useMemo(
    () =>
      index.rules.flatMap((rule) => {
        const source = index.byId.get(rule.entity);
        if (
          rule.family !== 'drawback' ||
          !rule.gives.startsWith('self:') ||
          !source ||
          source.selectable === false ||
          question.exclude.includes(source.id)
        )
          return [];
        return [{ source, rule }];
      }),
    [index, question.exclude],
  );
  return (
    <section className="tc-cause" aria-labelledby="tc-cause-title">
      <div className="tc-eyebrow">
        <Shield size={15} />
        Self-damage
      </div>
      <h2 id="tc-cause-title">What’s hurting you?</h2>
      <p>
        The source determines which defences can help. Choose a mapped effect or search for another
        item or skill above.
      </p>
      <div className="tc-options">
        {causes.map(({ source, rule }) => (
          <button type="button" key={rule.id} onClick={() => select(source)}>
            <PieceArt entity={source} />
            <span>
              <strong>{source.name}</strong>
              <small>{rule.clause.text}</small>
            </span>
          </button>
        ))}
      </div>
      {!causes.length && <p>No matching self-damage clauses remain. Check your exclusions.</p>}
      <Button variant="ghost" size="sm" onClick={clear}>
        Back to all ideas
      </Button>
    </section>
  );
}

function Examples({
  index,
  question,
  select,
  goal,
}: {
  index: Index;
  question: SavedQuery;
  select: (e: Entity) => void;
  goal: (value: SavedQuery) => void;
}) {
  const starters = useMemo(() => {
    const mapped = index.entities.filter(
      (e) => e.selectable !== false && !!index.byEntity.get(e.id)?.length,
    );
    const pick = (
      wanted: (e: Entity, r: NonNullable<ReturnType<Index['byEntity']['get']>>) => boolean,
    ) => mapped.find((e) => wanted(e, index.byEntity.get(e.id)!));
    return [
      {
        e: pick(
          (e, r) =>
            e.kind === 'unique' &&
            !!e.weapon &&
            r.some((x) => x.effect === 'converts') &&
            r.some((x) => !x.origin && x.gives.startsWith('can:')),
        ),
        text: 'Follow a conversion',
        hint: 'What can the new damage type enable?',
      },
      {
        e: pick((e, r) => e.kind === 'unique' && r.some((x) => x.gives === 'payoff:ailments')),
        text: 'Start at the payoff',
        hint: 'Find different ways to inflict ailments.',
      },
      {
        e: pick(
          (e, r) =>
            e.kind === 'unique' &&
            r.filter((x) => x.threshold?.key.startsWith('attribute:')).length >= 3,
        ),
        text: 'Stack attributes',
        hint: 'Make one investment work twice.',
        mode: 'scaling',
      },
      {
        e: pick(
          (e, r) =>
            e.kind === 'skill' && r.some((x) => x.family === 'drawback' && x.gives === 'self:fire'),
        ),
        text: 'Solve self-damage',
        hint: 'Which defences can actually help?',
      },
    ].filter((row) => !!row.e);
  }, [index]);
  const templates = [
    {
      label: 'Apply several ailments with one damage type',
      icon: Zap,
      mode: 'backward',
      target: 'payoff:ailments',
    },
    {
      label: 'Trigger Fire spells from melee hits',
      icon: Flame,
      mode: 'trigger',
      target: 'trigger:fire',
    },
    {
      label: 'Apply Armour to elemental hits',
      icon: Shield,
      mode: 'backward',
      target: 'mitigation:elemental:hit',
    },
    {
      label: 'Find a Heavy Stun source',
      icon: Waypoints,
      mode: 'backward',
      target: 'event:heavy-stun',
    },
  ];
  return (
    <div className="tc-start">
      <div className="tc-inspiration">
        <h2>Explore build ideas</h2>
        <p>Start with a skill, unique or mechanic to see what it can enable.</p>
        <div className="tc-outcome-chooser">
          <Select
            aria-label="Start with an outcome"
            value=""
            onChange={(event) => {
              const choice = templates.find((t) => t.target === event.target.value);
              if (choice)
                goal({
                  ...question,
                  mode: choice.mode,
                  goal: choice.target,
                  question: choice.label,
                });
            }}
          >
            <option value="">Start with an outcome…</option>
            {templates.map((t) => (
              <option key={t.target} value={t.target}>
                {t.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <section className="tc-starter-section" aria-label="Ideas from your local references">
        <header className="tc-start-section-heading">
          <h3>Items and skills</h3>
        </header>
        <div className="tc-starters">
          {starters.map(({ e, text, hint, mode }) => (
            <button
              type="button"
              key={e!.id}
              onClick={() =>
                mode
                  ? goal({
                      ...question,
                      seeds: [e!.id],
                      mode,
                      exclude: question.exclude.filter((id) => id !== e!.id),
                    })
                  : select(e!)
              }
            >
              <PieceArt entity={e} />
              <span>
                <small>{text}</small>
                <strong>{e!.name}</strong>
                <span>{hint}</span>
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      </section>
      <section className="tc-templates">
        <h3>Start with an outcome</h3>
        {templates.map((t) => (
          <button
            key={t.target}
            type="button"
            onClick={() => goal({ ...question, mode: t.mode, goal: t.target, question: t.label })}
          >
            <t.icon size={15} />
            {t.label}
            <ArrowRight size={15} />
          </button>
        ))}
      </section>
    </div>
  );
}

function Boundary({
  index,
  report,
  retry,
  changes,
  onInspect,
}: {
  index: Index;
  onInspect: (id: string) => void;
  report?: Report;
  retry: () => void;
  changes: () => void;
}) {
  return (
    <div className="tc-boundary">
      {report?.rejected.length ? (
        <details>
          <summary>Conflicts checked · {report.rejected.length}</summary>
          <ul>
            {report.rejected.map((row, i) => (
              <li key={i}>
                <strong>{row.headline}</strong>
                <p>{row.conflicts.join(' ')}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <details>
        <summary>
          {report
            ? (report.truncated ? 'Bounded results' : 'Search details') +
              ' · ' +
              report.visited +
              (report.visited === 1 ? ' state' : ' states')
            : 'Offline sources'}{' '}
          · {index.rules.length.toLocaleString('en')} rules
        </summary>
        {report && (
          <p>
            {report.truncated ? 'Search limits were reached. Other routes may exist. ' : ''}
            {Object.entries(report.cuts)
              .map(([key, n]) => key + ' ' + n)
              .join(' · ')}
          </p>
        )}
        <p>
          {index.entities.length.toLocaleString('en')} records · {index.revision}
        </p>
        <p>Only mapped rules count. Damage, uptime and costs may still be unknown.</p>
        <Coverage key={index.revision} index={index} onInspect={onInspect} />
        <details>
          <summary>Source revisions</summary>
          {Object.entries(index.manifest).map(([k, v]) => (
            <p key={k}>
              <strong>{k}</strong> · {v.split(';').join(' · ')}
            </p>
          ))}
        </details>
        {index.issues.length > 0 && (
          <Button onClick={retry} variant="outline">
            Retry local sources
          </Button>
        )}
      </details>
      <Button variant="ghost" size="sm" onClick={changes}>
        Catalog changes <ArrowRight size={13} />
      </Button>
    </div>
  );
}

function RecentConcepts({
  index,
  visible,
  review,
}: {
  index: Index;
  visible: boolean;
  review: (id: string) => void;
}) {
  const [library, setLibrary] = useState(readConceptStore);
  useEffect(() => {
    if (!visible) return;
    const refresh = (event?: StorageEvent) => {
      if (!event || event.key === conceptStorageKey || event.key === null)
        setLibrary(readConceptStore());
    };
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [visible]);
  const recent = [...library.store.concepts].sort((a, b) => b.savedAt - a.savedAt).slice(0, 3);
  if (!recent.length) return null;
  return (
    <section className="tc-recent" aria-label="Recent concepts">
      <h3>Recent concepts{library.durable ? '' : ' · Session only'}</h3>
      <div>
        {recent.map((idea) => {
          const seed = index.byId.get(idea.query.seeds[0] ?? idea.query.skillId ?? '');
          const mode = idea.query.free ? 'Free search' : 'Use current build';
          return (
            <button
              key={idea.id}
              type="button"
              aria-label={'Review concept · ' + idea.name}
              onClick={() => review(idea.id)}
            >
              <PieceArt entity={seed} />
              <span>
                <strong>{idea.name}</strong>
                <small>
                  {idea.revision !== index.revision ? 'Review sources' : mode}
                  {seed && ' · ' + seed.name}
                </small>
              </span>
              <ArrowRight size={14} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Workspace({ index, ...props }: Props & { index: Index; buildId: string }) {
  const { build, data, active, start } = props;
  const [state, setState] = useState<SavedQuery>(() => ({ ...emptyQuestion(), free: start.free }));
  const [history, remember] = useState<SavedQuery[]>([]);
  const [sheet, open] = useState<Sheet>();
  const [reviewId, setReviewId] = useState('');
  function library(id = '') {
    setReviewId(id);
    open('library');
  }
  const [trial, setTrial] = useState<{
    concept: NonNullable<Report['results'][number]>;
    query: Query;
    base: Build;
    identity: string;
  }>();
  const [reference, inspect] = useState<Entity>();
  const [swap, replace] = useState<Entity>();
  const focusSwapOnClose = useRef(false);
  const [selection, select] = useState(0);
  const [notice, inform] = useState('');
  const [choice, choose] = useState<string>();
  const [pool, setReport] = useState<Report>();
  const [busy, loading] = useState(false);
  const [count, progress] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const lastStart = useRef<Props['start'] | null>(null);
  const cache = useRef(new Map<string, Report>());
  const knownIds = useMemo(
    () => new Set([...index.byId.keys(), ...index.rules.flatMap(inputs).filter(canAssume)]),
    [index],
  );
  const context = useMemo(
    () => questionContext(state, build, index, data),
    [state, build, index, data],
  );
  const { base, query, unavailableSet } = context;
  const contextIndex = useMemo(() => contextualIndex(index, data, base), [index, data, base]);
  const scanning = state.options?.scan === 'yes';
  const needsCause =
    !!state.question && state.mode === 'solve' && !state.seeds.length && !state.goal && !scanning;
  const hasQuery =
    !needsCause &&
    !!(
      scanning ||
      state.goal ||
      state.seeds.length ||
      state.skillId ||
      (!state.free && query.locked?.length)
    );
  // Keep absolute selection for saved routes, but compare and navigate within a batch.
  const batchSize = 5;
  const offset = scanning ? Math.floor(selection / batchSize) * batchSize : 0;
  const position = selection - offset;
  const report =
    scanning && pool ? { ...pool, results: pool.results.slice(offset, offset + batchSize) } : pool;
  const lastBatch = scanning && !!pool?.results.length && offset + batchSize >= pool.results.length;
  const c = report?.results[position];
  // The pairing browser is a catalog view. Never substitute its hints for the
  // checks, exclusions or negative evidence of a multi-piece rule search.
  const single = !scanning && state.seeds.length === 1 ? index.byId.get(state.seeds[0]) : undefined;
  const browse = single && (single.kind === 'unique' || single.kind === 'skill') && single.selectable !== false &&
    (single.kind !== 'skill' || data.skills?.gems?.some(gem => gem.id === single.rawId && playable(gem))) &&
    currentEntity(index, single.rawId)?.id === single.id
    ? <Button size="sm" variant="outline" className="theory-build-around" onClick={() =>
      props.onBuild({ kind: single.kind === 'skill' ? 'skill' : 'unique', id: single.rawId },
        new Set(state.exclude.map(id => index.byId.get(id)?.rawId ?? id)))}>
      <Compass size={14}/>Build around {single.name}
    </Button> : null;
  const saved = useMemo(() => saveSelection(state, c, choice), [state, c, choice]);
  const close = () => {
    open(undefined);
    setTrial(undefined);
  };
  function beginTrial(advice: boolean) {
    if (!c) return;
    setTrial({ concept: c, query, base, identity: JSON.stringify(build) });
    open(advice ? 'advice' : 'trial');
  }
  const stale = !!trial && !state.free && trial.identity !== JSON.stringify(build);
  function update(next: SavedQuery, message = '', restore = false) {
    remember((old) => [...old.slice(-19), state]);
    controller.current?.abort();
    setReport(undefined);
    select(0);
    choose(restore ? next.options?.chosenDelivery : undefined);
    if (next.free !== state.free) props.onScope(next.free);
    setState(restore ? next : withoutSelection(next));
    inform(message);
    replace(undefined);
    close();
  }
  function source(id: string) {
    const e = index.byId.get(id);
    if (!e) return;
    inspect(e);
    open('reference');
  }
  function pick(e: Entity) {
    if (e.selectable === false && developmentReference(e.name)) {
      source(e.id);
      return;
    }
    if (state.seeds.includes(e.id) && !swap) {
      source(e.id);
      return;
    }
    if (e.kind === 'term' && !index.byEntity.has(e.id)) {
      const parsed = parseQuestion(e.name, index);
      if (parsed.query.goal) {
        update({ ...state, goal: parsed.query.goal, mode: 'backward' });
        return;
      }
      source(e.id);
      return;
    }
    const swapped = swap
      ? {
          ...state,
          seeds: unique([...(c?.pieces ?? state.seeds)]),
          exclude: unique([...state.exclude, swap.id]),
        }
      : state;
    const next = onRecord(index, swapped, e, swap?.id);
    update(
      next,
      e.selectable === false
        ? 'Historical or grant-only source selected. Verify access before trial.'
        : '',
    );
  }
  function ask(text: string, question = state) {
    const parsed = parseQuestion(text, index);
    const p = parsed.query;
    const seeds = unique([...question.seeds, ...p.seeds]);
    if (!seeds.length && !p.goal && p.mode === 'solve') {
      update(
        modifyOptions(
          { ...question, question: text, seeds, mode: 'solve', intent: 'Solve', goal: '' },
          { scan: undefined, clause: undefined, remove: undefined },
        ),
        parsed.unresolved.length ? 'Unresolved words · ' + parsed.unresolved.join(', ') : '',
      );
      return;
    }
    if (!seeds.length && !p.goal && !question.goal) {
      const hit = lookup(index, text, 1)[0];
      if (hit) {
        if (question === state) pick(hit);
        else update(onRecord(index, question, hit));
        return;
      }
      inform(
        'No local rule or source matches “' +
          text +
          '”. Try a different phrase or choose an outcome.',
      );
      return;
    }
    const mode = seeds.length > 1 ? 'connect' : (p.mode ?? question.mode);
    update(
      modifyOptions(
        { ...question, question: text, seeds, mode, goal: p.goal ?? question.goal },
        { scan: undefined, clause: undefined, preferWeapon: p.preferWeapon ? 'yes' : undefined },
      ),
      parsed.unresolved.length ? 'Unresolved words · ' + parsed.unresolved.join(', ') : '',
    );
  }
  useEffect(() => {
    if (!active) {
      close();
      return;
    }
    if (lastStart.current === start) return;
    lastStart.current = start;
    if (start.id) {
      const record = currentEntity(index, start.id);
      const question = { ...emptyQuestion(), free: start.free };
      if (record) update(onRecord(index, question, record));
      else ask(start.id, question);
    } else if (start.free !== state.free) {
      update(changeScope(state, start.free));
    }
    const frame = requestAnimationFrame(() =>
      document.getElementById('tc-question')?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [active, start, index]);

  useEffect(() => {
    if (!hasQuery || !active || unavailableSet) {
      loading(false);
      if (!hasQuery || unavailableSet) setReport(undefined);
      return;
    }
    const task = new AbortController();
    controller.current = task;
    progress(0);
    const key = JSON.stringify([index.revision, query, scanning, base]);
    const cached = cache.current.get(key);
    const finish = (next: Report) => {
      if (task.signal.aborted) return;
      setReport(next);
      loading(false);
      const saved = selectedBranch(state, next.results);
      select((current) =>
        saved >= 0 ? saved : Math.min(current, Math.max(0, next.results.length - 1)),
      );
      if (state.options?.branch0 && saved < 0)
        inform(
          'The saved route could not be reproduced in this context. Showing the current results.',
        );
      if (!cached) {
        if (cache.current.size >= 16) cache.current.delete(cache.current.keys().next().value!);
        cache.current.set(key, next);
      }
    };
    if (cached) {
      finish(cached);
      return () => task.abort();
    }
    setReport(undefined);
    loading(true);
    const timer = setTimeout(async () => {
      try {
        if (task.signal.aborted) return;
        const report = scanning
          ? await findIdeaPool(contextIndex, query, task.signal, (n) => {
              if (!task.signal.aborted) progress(n);
            })
          : await cooperatively(searchStates(contextIndex, query), task.signal);
        finish(report);
      } catch (reason) {
        if (task.signal.aborted) return;
        inform(
          reason instanceof Error
            ? reason.message
            : 'The search failed. Clear the filters and retry.',
        );
        loading(false);
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      task.abort();
    };
  }, [
    active,
    contextIndex,
    query,
    index.revision,
    scanning,
    hasQuery,
    base,
    state,
    unavailableSet,
  ]);
  function cancel() {
    controller.current?.abort();
    loading(false);
    update(
      modifyOptions(
        { ...state, seeds: [], goal: '', question: '', mode: 'forward' },
        { scan: undefined },
      ),
      'Search cancelled. Your saved concepts are unchanged.',
    );
  }
  function pinAll(ids: string[], fromBoard = false) {
    const records = ids.map((id) => currentEntity(index, id));
    const resolved = unique(records.flatMap((e) => e?.id ?? []));
    if (resolved.length !== ids.length) {
      inform(
        'Some selected references are missing or duplicate. Select exact current sources before transferring.',
      );
      close();
      return;
    }
    const start = fromBoard
      ? modifyOptions(
          { ...state, skillId: undefined, assume: [] },
          {
            definition: undefined,
            part: undefined,
            skillLevel: undefined,
            itemLevel: undefined,
          },
        )
      : state;
    const removal = state.mode === 'remove' && !fromBoard ? state.options?.remove : undefined;
    const excluded = unique([...state.exclude, ...(removal ? [removal] : [])]).filter(
      (id) => !resolved.includes(id),
    );
    const clearSkill = removal && !resolved.includes(removal) && state.skillId === removal;
    update(
      modifyOptions(
        {
          ...start,
          seeds: resolved,
          mode: resolved.length > 1 ? 'connect' : 'forward',
          goal: '',
          question: '',
          skillId: clearSkill ? undefined : start.skillId,
          exclude: excluded,
        },
        {
          scan: undefined,
          clause: undefined,
          remove: undefined,
          ...(clearSkill ? { part: undefined, definition: undefined, skillLevel: undefined } : {}),
        },
      ),
    );
  }
  const actions: SourceActions = {
    onOpen: source,
    onAffix: (base, affix, level) =>
      update(
        modifyOptions(
          {
            ...state,
            seeds: [base.id, affix.id],
            goal: '',
            mode: 'connect',
            question: '',
            exclude: state.exclude.filter((id) => id !== base.id && id !== affix.id),
          },
          { itemLevel: level, remove: undefined, clause: undefined, scan: undefined },
        ),
      ),
    onPin: (id) => {
      if (!state.seeds.includes(id)) {
        const e = index.byId.get(id);
        if (e) pick(e);
      } else
        update(
          modifyOptions(
            { ...state, seeds: state.seeds.filter((x) => x !== id), mode: 'forward' },
            { clause: undefined, scan: undefined },
          ),
        );
    },
    onExclude: (id) => {
      const seeds = state.seeds.filter((x) => x !== id);
      update(
        modifyOptions(
          {
            ...state,
            seeds,
            exclude: state.exclude.includes(id)
              ? state.exclude.filter((x) => x !== id)
              : [...state.exclude, id],
            mode: seeds.length < 2 && state.mode === 'connect' ? 'forward' : state.mode,
          },
          { clause: undefined },
        ),
      );
    },
    onSwap: (id) => {
      focusSwapOnClose.current = !!sheet;
      close();
      replace(index.byId.get(id));
      requestAnimationFrame(() => document.getElementById('tc-question')?.focus());
    },
    onRemove: (id) =>
      update(
        modifyOptions(
          { ...state, seeds: c?.pieces ?? state.seeds, goal: '', mode: 'remove' },
          { remove: id, scan: undefined, clause: undefined },
        ),
      ),
    onAssume: (f) => {
      if (canAssumeFor(f, query, index))
        update(
          { ...state, assume: unique([...state.assume, f]) },
          'Hypothetical input only. It is never counted as a measured result.',
        );
    },
    onClause: (e, id) =>
      update(
        modifyOptions(
          {
            ...state,
            seeds: [e.id],
            goal: '',
            mode: chooseMode(index, e) ?? 'forward',
            question: '',
            exclude: state.exclude.filter((x) => x !== e.id),
          },
          { clause: id, scan: undefined, remove: undefined },
        ),
      ),
  };
  function restore(next: SavedQuery) {
    if (
      !intents.includes(next.intent as never) ||
      !Object.hasOwn(modes, next.mode) ||
      next.assume.some((f) => !knownIds.has(f) || !canAssume(f)) ||
      (next.skillId && index.byId.get(next.skillId)?.kind !== 'skill') ||
      (next.goal && !Object.hasOwn(goals, next.goal) && !index.producers.has(next.goal))
    ) {
      close();
      inform('This query has unsupported settings. Review the saved references before loading.');
      return;
    }
    update(next, 'Replayed against the current local rules.', true);
  }
  const allPieces = c?.pieces ?? state.seeds;
  const directConflict =
    report?.visited === 1 && report.rejected.length > 0 && report.results.length === 0;
  const chooseAbsolute = (i: number) => {
    select(i);
    choose(undefined);
    close();
  };
  const chooseResult = (i: number) => chooseAbsolute(offset + i);
  return (
    <section className="tc" aria-label="Build discovery">
      <QuestionBar
        index={index}
        state={state}
        query={query}
        onRecord={pick}
        onSearch={ask}
        onChange={update}
        swapping={swap}
        onCancelSwap={() => replace(undefined)}
        scanning={busy && scanning}
        onInspect={source}
        restart={lastBatch}
        onScan={() => {
          if (scanning && pool?.results.length) {
            chooseAbsolute(lastBatch ? 0 : offset + batchSize);
            inform('');
            return;
          }
          update(
            modifyOptions(
              { ...state, question: '', seeds: [], mode: 'forward', assume: [] },
              { scan: 'yes', clause: undefined, remove: undefined },
            ),
          );
        }}
        onLibrary={() => library()}
        onBoard={() => open('boards')}
        onOptions={() => open('options')}
        onReset={() => update({ ...emptyQuestion(), free: state.free })}
        onUndo={
          !history.length
            ? undefined
            : () => {
                const prev = history.at(-1)!;
                remember(history.slice(0, -1));
                props.onScope(prev.free);
                setState(prev);
                setReport(undefined);
                select(0);
                choose(undefined);
                inform('');
                replace(undefined);
              }
        }
      />
      {index.issues.length > 0 && (
        <div className="tc-notice">
          <p>Partial index · {index.issues.slice(0, 3).join(' · ')}</p>
          <Button variant="outline" size="sm" onClick={props.onRetry}>
            Retry sources
          </Button>
        </div>
      )}
      {unavailableSet && (
        <div className="tc-notice" role="alert">
          <span>{unavailableSet}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => update(modifyOptions(state, { set: undefined }))}
          >
            Use available set {query.set}
          </Button>
        </div>
      )}
      {[notice, ...context.warnings].filter(Boolean).map((text) => (
        <p key={text} className="tc-notice" role="status">
          {text}
        </p>
      ))}
      {!state.free && (
        <p className="tc-help">
          {String(build.name ?? build.className ?? 'Current character')} · Set {query.set} ·{' '}
          {context.equipment.length} matched items ·{' '}
          {state.options?.keep === 'no' ? 'Replacements allowed' : 'Equipped gear locked'}
        </p>
      )}
      {busy && (
        <div className="tc-progress" role="status">
          <Sparkles size={19} />
          <span>
            {scanning
              ? 'Finding ideas · ' + count + ' states checked'
              : 'Checking the selected pieces…'}
          </span>
          <Button variant="outline" size="sm" onClick={cancel}>
            Cancel search
          </Button>
        </div>
      )}
      {needsCause && !busy && (
        <DrawbackSources
          index={index}
          question={state}
          select={pick}
          clear={() => update({ ...emptyQuestion(), free: state.free })}
        />
      )}
      {!hasQuery && !busy && !needsCause && (
        <>
          <Examples index={index} question={state} select={pick} goal={update} />
          <RecentConcepts index={index} visible={!sheet && active} review={library} />
        </>
      )}
      {scanning && pool && c && !busy && (
        <p className="tc-help" role="status">
          Ideas {offset + 1}–{Math.min(offset + batchSize, pool.results.length)} of{' '}
          {pool.results.length}
          {lastBatch && ' · End of this search'}
        </p>
      )}
      {report && c && !busy && (
        <div className={'tc-layout' + (report.results.length === 1 ? ' is-single' : '')}>
          <Result
            key={c.id}
            build={props.build}
            buildId={props.buildId}
            index={index}
            data={data}
            query={query}
            c={c}
            position={position}
            total={report.results.length}
            onSelect={chooseResult}
            actions={actions}
            onTrial={beginTrial}
            onSave={() => library()}
            onCompare={() => open('compare')}
            onBoard={() => open('boards')}
            onPinAll={() => pinAll(c.pieces)}
            onRestore={() => pinAll(query.seeds)}
            canCompare={report.results.length > 1}
          />
          {report.results.length > 1 && (
            <ResultList
              index={index}
              report={report}
              selected={position}
              query={query}
              onSelect={chooseResult}
            />
          )}
        </div>
      )}
      {report && c && !busy && browse && <div className="tc-pairing-link">{browse}</div>}
      {report && !c && !busy && (
        <section className="tc-no-result">
          <CircleAlert size={20} />
          <h2>
            {browse ? 'Explore individual pairings' : directConflict
              ? 'These choices conflict'
              : report.rejected.length
                ? 'No valid route in this search'
                : 'No supported connection found'}
          </h2>
          <p>
            {unique([
              ...report.rejected.slice(0, 1).flatMap((row) => row.conflicts),
              ...report.issues,
            ]).join(' ')}
          </p>
          {browse && <p>The rule search found no complete chain. Check skills, supports, gear and passive options individually.</p>}
          <div className="tc-actions">
            {browse}
            {state.seeds.map((id) => (
              <Button variant="outline" key={id} onClick={() => source(id)}>
                <PieceArt entity={index.byId.get(id)} />
                Inspect {index.byId.get(id)?.name ?? id}
              </Button>
            ))}
            <Button variant="outline" onClick={() => open('options')}>
              Adjust limits
            </Button>
            {directConflict && state.seeds.length > 1 ? (
              <Button onClick={() => actions.onSwap(state.seeds.at(-1)!)}>Swap last pin</Button>
            ) : (
              <Button onClick={() => update({ ...state, goal: '', mode: 'missing' })}>
                What’s missing?
              </Button>
            )}
          </div>
        </section>
      )}
      <Boundary
        index={index}
        report={report}
        onInspect={source}
        retry={props.onRetry}
        changes={() => open('changes')}
      />
      <Dialog
        open={!!sheet}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        {sheet && (
          <DialogContent
            className={'tc-dialog tc-' + sheet + '-dialog'}
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              // Restoring focus to the source would close the replacement suggestions.
              if (focusSwapOnClose.current) {
                focusSwapOnClose.current = false;
                event.preventDefault();
                document.getElementById('tc-question')?.focus();
                return;
              }
              // On an edit the opening result may no longer exist. Preserve normal
              // trigger restoration for all other cases, including a nested select.
              requestAnimationFrame(() => {
                const input = document.getElementById('tc-question');
                if (input?.offsetParent && document.activeElement === document.body)
                  input.focus({ preventScroll: true });
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>{titles[sheet]}</DialogTitle>
              {(sheet === 'trial' || sheet === 'advice') && (
                <DialogDescription>
                  Review the proposed changes. Closing this window discards unsaved trials.
                </DialogDescription>
              )}
            </DialogHeader>
            <div className="tc-sheet-body" key={sheet}>
              {sheet === 'options' && (
                <Limits state={state} build={build} data={data} index={index} onChange={update} />
              )}
              {sheet === 'reference' && reference && (
                <SourceSheet
                  key={reference.id}
                  entity={reference}
                  index={index}
                  data={data}
                  query={query}
                  actions={actions}
                  onSkill={props.onSkill}
                  onNode={props.onNode}
                  onClose={close}
                />
              )}
              {sheet === 'changes' && (
                <CatalogChanges
                  current={index}
                  query={saved}
                  build={build}
                  partial={!!data.issues.length || !!index.issues.length}
                  onInspect={source}
                />
              )}
              {sheet === 'library' && (
                <ConceptLibrary
                  initialId={reviewId}
                  onChanges={() => open('changes')}
                  index={index}
                  data={data}
                  query={saved}
                  revision={index.revision}
                  knownIds={knownIds}
                  onLoad={restore}
                />
              )}
              {sheet === 'boards' && (
                <BoardTransfer pieces={allPieces} data={data} onPin={(ids) => pinAll(ids, true)} />
              )}
              {sheet === 'compare' && report && c && (
                <Comparison
                  results={report.results}
                  index={index}
                  selected={position}
                  query={query}
                  onSelect={chooseResult}
                />
              )}
              {(sheet === 'trial' || sheet === 'advice') && trial && (
                <>
                  {stale && (
                    <div className="tc-notice" role="alert">
                      The active build changed. This preview still uses the original snapshot.
                      <Button variant="outline" onClick={close}>
                        Close and refresh
                      </Button>
                    </div>
                  )}
                  <div inert={stale}>
                    <TrialSheet
                      advice={sheet === 'advice'}
                      concept={trial.concept}
                      index={index}
                      data={data}
                      build={trial.base}
                      free={state.free}
                      query={trial.query}
                      initialChoice={choice}
                      onChoose={choose}
                    />
                  </div>
                </>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

export default function Explorer(props: Props) {
  const lab = useLab();
  const value = useIndex(props.data);
  const refreshing = !!value && !same(props.data, value.data);
  if (value?.error && !refreshing)
    return (
      <section className="tc tc-no-result">
        <CircleAlert size={20} />
        <h2>Local references unavailable</h2>
        <p role="alert">{value.error}</p>
        {props.data.issues.length > 0 && (
          <details>
            <summary>Missing references · {props.data.issues.length}</summary>
            {props.data.issues.map((issue) => (
              <p key={issue}>{issue}</p>
            ))}
          </details>
        )}
        <Button onClick={props.onRetry}>Retry discovery</Button>
      </section>
    );
  if (!value?.index)
    return (
      <div className="tc-progress" role="status">
        <Compass size={19} />
        Indexing local mechanics…
      </div>
    );
  // Preserve the question and its undo history on a partial-source retry.
  // Never replay a query with records from one revision and rules from another.
  return (
    <>
      {refreshing && (
        <div className="tc-progress" role="status">
          Checking refreshed references…
        </div>
      )}
      <div hidden={refreshing}>
        <Workspace
          {...props}
          data={value.data}
          active={props.active && !refreshing}
          index={value.index}
          buildId={lab.id}
        />
      </div>
    </>
  );
}
