import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight, GitCompareArrows } from '@/components/ui/icons';
import type { Build } from '../platform';
import {
  archiveCatalog,
  keepHistory,
  readHistory,
  unpackCatalog,
  type HistoryView,
} from './catalog-history';
import { readConceptStore, type SavedQuery } from './concept-store';
import { questionContext } from './explorer-model';
import { describe } from './presentation';
import { indexing } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import {
  compareReplay,
  comparingCatalogs,
  type CatalogComparison,
  type CatalogChange,
  type SavedConceptReplay,
} from '../../../../../calculation-engine/poe2/discovery/changes.ts';
import { cooperatively } from '../../../../../calculation-engine/poe2/discovery/work.ts';
import { searchStates } from '../../../../../calculation-engine/poe2/discovery/search.ts';
import { findIdeas } from '../../../../../calculation-engine/poe2/discovery/ideas.ts';
import { useLab } from '../intelligence/lab';
import { planPrefix } from '../decisions/plan';
import { reviewRecords } from '../patch-review/model';
import { protectedInteractionsKey, readProtectedInteractions } from './interaction-checks-model';
import type {
  Clause,
  Concept,
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import './CatalogChanges.css';

type Checked = { comparison: CatalogComparison; prior?: Index };
type Run = { report: SavedConceptReplay; name: string; build: Build };
type Props = {
  current: Index;
  query: SavedQuery;
  build: Build;
  partial: boolean;
  onInspect: (id: string) => void;
};

function Replayed({
  items,
  source,
  query,
  title,
}: {
  items: Concept[];
  source: Index;
  query: Query;
  title: string;
}) {
  if (!items.length) return null;
  return (
    <details className="tc-diff-paths" open={title !== 'Retained'}>
      <summary>
        {title} · {items.length}
      </summary>
      {items.map((c) => {
        const copy = describe(source, c, query);
        return (
          <article key={c.id}>
            <strong>{copy.title}</strong>
            <p>{copy.body}</p>
            <small>{c.pieces.map((id) => source.byId.get(id)?.name ?? id).join(' · ')}</small>
          </article>
        );
      })}
    </details>
  );
}

// Compare multisets so repeated levels or identical modifiers are not
// silently dropped. Pick the changed lines first, wherever they occur.
function changedClauses(e: Entity, other?: Entity) {
  const key = ({ id: _id, refs: _refs, ...rest }: Clause) => JSON.stringify(rest);
  const matches = new Map<string, number>();
  for (const clause of other?.clauses ?? []) {
    const k = key(clause);
    matches.set(k, (matches.get(k) ?? 0) + 1);
  }
  return e.clauses.filter((c) => {
    const k = key(c),
      count = matches.get(k);
    if (!count) return true;
    matches.set(k, count - 1);
    return false;
  });
}
const metadata: Partial<Record<keyof Entity, string>> = {
  name: 'Name',
  variant: 'Variant',
  family: 'Family',
  slot: 'Slot',
  socketClass: 'Socket class',
  weapon: 'Weapon',
  weapons: 'Weapon restrictions',
  tags: 'Tags',
  types: 'Types',
  grants: 'Grants',
  baseStats: 'Base values',
  support: 'Support compatibility',
  level: 'Level',
  dropLevel: 'Drop level',
  allowedSlots: 'Allowed slots',
  incompatible: 'Conflicts',
  ascendancy: 'Ascendancy',
  choice: 'Choice',
  className: 'Class',
  links: 'Connections',
  manual: 'Manual use',
  selectable: 'Selectable',
  availability: 'Availability',
  acquisition: 'Acquisition',
  rarity: 'Rarity',
  primaryDefinition: 'Skill definition',
  free: 'Free allocation',
  requirements: 'Requirements',
  affixType: 'Affix type',
  sourceTags: 'Source tags',
  spawnWeights: 'Spawn weights',
  modPoolLinks: 'Modifier pool links',
  definitions: 'Skill definitions',
  instillation: 'Instillation',
};
function readable(value: unknown): ReactNode {
  if (value === undefined) return 'Unspecified';
  if (value === null) return 'None';
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string')
    return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return 'None';
    const render = (item: unknown, index: number) => <li key={index}>{readable(item)}</li>;
    return value.length > 4 ? (
      <details>
        <summary>{value.length} entries</summary>
        <ul>{value.map(render)}</ul>
      </details>
    ) : (
      <ul>{value.map(render)}</ul>
    );
  }
  if (typeof value === 'object')
    return (
      <dl>
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{readable(item)}</dd>
          </div>
        ))}
      </dl>
    );
  return String(value);
}
function RecordDiff({ row, onInspect }: { row: CatalogChange; onInspect: Props['onInspect'] }) {
  const [open, expand] = useState(false);
  const fields = (Object.keys(metadata) as (keyof Entity)[]).filter(
    (k) =>
      !row.before || !row.after || JSON.stringify(row.before[k]) !== JSON.stringify(row.after[k]),
  );
  return (
    <details onToggle={(event) => expand(event.currentTarget.open)}>
      <summary>
        {row.name} · {row.kind}
      </summary>
      {open && (
        <>
          <p>{row.explanation}</p>
          {[row.before, row.after].map((e, i) => {
            if (!e) return null;
            const lines = changedClauses(e, i ? row.before : row.after);
            const line = (c: Clause, n: number) => (
              <p key={n}>
                {c.level && <small>Level {c.level} · </small>}
                {c.text}
                {Object.keys(c.stats).length > 0 && (
                  <small>
                    {' '}
                    ·{' '}
                    {Object.entries(c.stats)
                      .map(([k, v]) => k + ' ' + v)
                      .join(' · ')}
                  </small>
                )}
              </p>
            );
            return (
              <div key={i}>
                <strong>{i ? 'Now' : 'Previously'}</strong>
                {fields.map((field) => (
                  <div className="tc-change-field" key={field}>
                    <strong>{metadata[field]}</strong>
                    {readable(e[field])}
                  </div>
                ))}
                {lines.slice(0, 8).map(line)}
                {lines.length > 8 && (
                  <details>
                    <summary>Show {lines.length - 8} more source lines</summary>
                    {lines.slice(8).map(line)}
                  </details>
                )}
                {!lines.length && !fields.length && (
                  <p>{e.name} · No differing modifier text on this side.</p>
                )}
              </div>
            );
          })}
          {row.after && (
            <Button size="sm" variant="ghost" onClick={() => onInspect(row.id)}>
              Inspect current source <ArrowRight size={14} />
            </Button>
          )}
        </>
      )}
    </details>
  );
}

export function CatalogChanges({ current, query, build, partial, onInspect }: Props) {
  const lab = useLab();
  const [view, show] = useState<HistoryView>();
  const [checked, review] = useState<Checked>();
  const [busy, phase] = useState('');
  const [notice, say] = useState('');
  const [replace, confirm] = useState(false);
  const [filter, chooseFilter] = useState('semantic');
  const [text, search] = useState('');
  const [limit, more] = useState(12);
  const [chosen, choose] = useState('');
  const [saved] = useState(readConceptStore);
  const [result, setResult] = useState<Run>();
  const task = useRef<AbortController | null>(null);
  const previous = view?.archive;
  const same = previous?.revision === current.revision;
  const comparison = checked?.comparison;
  const selected = saved.store.concepts.find((c) => c.id === chosen);
  const question = selected?.query ?? query;
  const hasQuestion = !!(
    question.seeds.length ||
    question.goal ||
    question.skillId ||
    question.options?.scan === 'yes' ||
    !question.free
  );
  const changes = useMemo(() => {
    const all = filter === 'wording' ? comparison?.wordingOnly : comparison?.semantic;
    const word = text.trim().toLowerCase();
    return (
      all?.filter(
        (row) =>
          (filter === 'semantic' || filter === 'wording' || row.kind === filter) &&
          (!word ||
            [row.name, row.id, row.explanation].some((s) => s.toLowerCase().includes(word))),
      ) ?? []
    );
  }, [comparison, text, filter]);

  function start(name: string, work: (signal: AbortSignal) => Promise<void>) {
    task.current?.abort();
    const ctrl = new AbortController();
    task.current = ctrl;
    phase(name);
    say('');
    void work(ctrl.signal)
      .catch((error) => {
        if (!ctrl.signal.aborted)
          say(error instanceof Error ? error.message : 'Unable to check this catalog.');
      })
      .finally(() => {
        if (task.current === ctrl) {
          phase('');
          task.current = null;
        }
      });
  }
  useEffect(() => {
    start('Checking local history', async (signal) => {
      const existing = await readHistory();
      if (!signal.aborted) show(existing);
    });
    return () => {
      task.current?.abort();
      task.current = null;
    };
  }, []);
  useEffect(() => {
    setResult(undefined);
  }, [build]);
  function stop() {
    task.current?.abort();
    task.current = null;
    phase('');
    say('Cancelled. Your saved concepts are unchanged.');
  }
  function keep() {
    if (!view || partial || busy) return;
    if (previous && !replace) {
      confirm(true);
      return;
    }
    confirm(false);
    start('Preparing a local copy', async (signal) => {
      // Do not overwrite a damaged baseline on the strength of a valid header.
      if (previous) await unpackCatalog(previous, signal);
      signal.throwIfAborted();
      const packed = await archiveCatalog(current, signal);
      signal.throwIfAborted();
      phase('Writing baseline');
      const next = await keepHistory(view, packed);
      if (signal.aborted) return;
      show(next);
      review(undefined);
      setResult(undefined);
      say(
        next.durable
          ? 'Catalog baseline saved on this device.'
          : 'Catalog baseline kept for this session.',
      );
    });
  }
  function compare() {
    if (!previous || busy) return;
    start('Checking saved records', async (signal) => {
      const catalog = await unpackCatalog(previous, signal);
      signal.throwIfAborted();
      phase('Comparing mechanics');
      const comparison = await cooperatively(comparingCatalogs(catalog, current), signal);
      signal.throwIfAborted();
      if (comparison.status !== 'compared') {
        review({ comparison });
        return;
      }
      phase('Building the earlier rule index');
      const prior = await cooperatively(indexing(catalog), signal);
      if (!signal.aborted) review({ comparison, prior });
    });
  }
  function replay() {
    const prior = checked?.prior;
    if (!prior || !comparison || busy || !hasQuestion) return;
    setResult(undefined);
    start('Replaying both catalogs', async (signal) => {
      // A source diff must use equivalent validation boundaries. A saved
      // normalized catalog has no mutable character or renderer tree data.
      const earlier = questionContext(question, build, prior).query;
      const latest = questionContext(question, build, current).query;
      const run = (ix: Index, q: Query) =>
        question.options?.scan === 'yes'
          ? findIdeas(ix, q, signal)
          : cooperatively(searchStates(ix, q), signal);
      const before = await run(prior, earlier);
      const now = await run(current, latest);
      signal.throwIfAborted();
      setResult({
        build,
        report: compareReplay(latest, comparison, now, before),
        name: selected?.name ?? 'Current question',
      });
    });
  }
  const rep = result?.build === build ? result.report : undefined;
  const patchImpacts = useMemo(
    () => reviewRecords([
      ...lab.entries.map((entry) => ({ id: entry.id, name: entry.name, kind: 'build' as const, value: entry.build })),
      ...lab.checkpointEntries.map(entry => ({ id: entry.id, name: entry.name, kind: 'build' as const, value: entry.build })),
      ...lab.entries.flatMap(entry => {
        try {
          const plan = localStorage.getItem(planPrefix + entry.id);
          const pins = localStorage.getItem('poe-companion.poe2.tree-pins.v1.' + entry.id);
          return [
            ...(plan ? [{ id: planPrefix + entry.id, name: entry.name, kind: 'item plan' as const,
              value: { plan: JSON.parse(plan), allocation: entry.build.tree } }] : []),
            ...(pins ? [{ id: 'pins:' + entry.id, name: entry.name, kind: 'route' as const, value: JSON.parse(pins) }] : []),
          ];
        } catch { return []; }
      }),
      ...saved.store.concepts.map((concept) => ({
        id: concept.id,
        name: concept.name,
        kind: concept.pinnedIds.some((id) => /^(?:unique|base|affix|augment):/u.test(id)) ? 'item plan' as const : 'route' as const,
        value: { ...concept.query, pinnedIds: concept.pinnedIds, variants: concept.variants },
      })),
      ...(() => {
        try {
          const store = readProtectedInteractions(globalThis.localStorage.getItem(protectedInteractionsKey));
          return store.interactions.flatMap((interaction) => {
            const entry = lab.entries.find((row) => row.id === interaction.buildId);
            return entry ? [{ id: `${interaction.buildId}:${interaction.id}`, name: `${entry.name} · ${interaction.title}`, kind: 'protected interaction' as const, value: entry.build }] : [];
          });
        } catch {
          return [];
        }
      })(),
    ]),
    [lab.entries, lab.checkpointEntries, saved.store.concepts],
  );
  return (
    <section className="tc-changes" aria-label="Compare local catalogs">
      <article className="tc-archive">
        <div>
          <h3>
            {!view
              ? 'Catalog history'
              : !previous
                ? 'No earlier snapshot is available.'
                : same
                  ? 'Baseline matches this catalog'
                  : 'Earlier baseline available'}
          </h3>
          {previous ? (
            <p>
              {previous.count.toLocaleString('en')} records saved{' '}
              {new Date(previous.savedAt).toLocaleDateString()} ·{' '}
              {(previous.payload.size / 1048576).toFixed(1)} MB
            </p>
          ) : (
            <p>
              Keep one local copy of the current mechanics. After a data update, check which
              connections changed. Characters and notes stay separate.
            </p>
          )}
          {!!previous && (
            <details>
              <summary>Revision details</summary>
              <p>Saved · {previous.revision}</p>
              <p>Current · {current.revision}</p>
              <p>
                Both catalogs are evaluated with the installed rules. This isolates source changes.
              </p>
            </details>
          )}
        </div>
        <div className="tc-actions">
          {previous && (
            <Button size="sm" disabled={!!busy || partial} onClick={compare}>
              <GitCompareArrows size={14} />
              Compare records
            </Button>
          )}
          {!same && view && (
            <Button
              size="sm"
              variant={previous ? 'outline' : 'default'}
              disabled={!!busy || partial}
              onClick={keep}
            >
              {previous
                ? replace
                  ? 'Confirm replacement'
                  : 'Replace baseline'
                : 'Keep current catalog'}
            </Button>
          )}
          {replace && (
            <Button size="sm" variant="ghost" onClick={() => confirm(false)}>
              Keep earlier copy
            </Button>
          )}
        </div>
      </article>
      {replace && (
        <p className="tc-warning">
          This replaces the one stored catalog. Saved characters and concepts won’t change.
        </p>
      )}
      {partial && (
        <p className="tc-warning">
          Load all source families before keeping or comparing a baseline.
        </p>
      )}
      {view?.warning && <p className="tc-warning">{view.warning}</p>}
      {busy ? (
        <div role="status" className="tc-actions">
          {busy}…{' '}
          {busy !== 'Writing baseline' && busy !== 'Checking local history' && (
            <Button size="sm" variant="outline" onClick={stop}>
              Cancel check
            </Button>
          )}
        </div>
      ) : (
        notice && <p role="status">{notice}</p>
      )}
      {comparison && <p role="status">{comparison.summary}</p>}
      <article className="tc-replay" aria-label="Patch impact intersection">
        <h3>Patch impact across saved builds and routes</h3>
        <p>
          Exact changed node IDs are checked across saved builds and Discover routes. This is a
          reference scan; it does not prove a mechanic is active or recalculate a build.
        </p>
        {patchImpacts.length ? patchImpacts.map((record) => (
          <details key={`${record.kind}:${record.id}`}>
            <summary>{record.name} · {record.kind} · {record.impacts.length} change(s)</summary>
            {record.impacts.map((impact) => (
              <p key={impact.change.id}>
                <strong>{impact.change.title}</strong> · {impact.change.summary}
                <br /><small>Found at {impact.paths.join(', ')}{impact.unresolved ? ' · target mapping unresolved' : ''}</small>
              </p>
            ))}
          </details>
        )) : <p>No saved build or Discover route contains a listed changed node ID.</p>}
      </article>
      {checked?.prior && comparison && (
        <>
          <article className="tc-replay">
            <h3>Recheck a concept</h3>
            <div className="tc-replay-actions">
              <Select
                aria-label="Choose a query to replay"
                disabled={!!busy}
                value={chosen}
                onChange={(e) => {
                  choose(e.target.value);
                  setResult(undefined);
                }}
              >
                <option value="">Current question</option>
                {saved.store.concepts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Button size="sm" disabled={!!busy || !hasQuestion} onClick={replay}>
                Replay both
              </Button>
            </div>
            <p>
              {hasQuestion
                ? (question.free ? 'Free search' : 'Both runs use the current character') +
                  ' · Checks catalog rules only. Verify route costs, sockets and links in a current trial.'
                : 'Start a search or choose a saved concept to recheck.'}
            </p>
            {saved.warning && <p className="tc-warning">{saved.warning}</p>}
            {rep && result && (
              <div className="tc-replayed">
                <strong>{result.name}</strong>
                <p role="status">{rep.summary}</p>
                {(rep.previous?.truncated || rep.current.truncated) && (
                  <p>These are bounded searches. An absent result can reflect a search cutoff.</p>
                )}
                {rep.current.issues.map((issue) => (
                  <p key={issue}>{issue}</p>
                ))}
                <Replayed
                  title="New connections"
                  items={rep.newlyOpened.filter((c) => !rep.revised.some((r) => r.latest === c))}
                  source={current}
                  query={rep.query}
                />
                <Replayed
                  title="No longer found"
                  items={rep.broken.filter((c) => !rep.revised.some((r) => r.earlier === c))}
                  source={checked.prior}
                  query={rep.query}
                />
                <Replayed
                  title="Updated evidence"
                  items={rep.revised.map((r) => r.latest)}
                  source={current}
                  query={rep.query}
                />
                <Replayed
                  title="New in these results"
                  items={rep.newlyListed}
                  source={current}
                  query={rep.query}
                />
                <Replayed
                  title="Outside these results"
                  items={rep.noLongerListed}
                  source={checked.prior}
                  query={rep.query}
                />
                <Replayed
                  title="Retained"
                  items={rep.retained}
                  source={current}
                  query={rep.query}
                />
              </div>
            )}
          </article>
          {!!comparison.changes.length && (
            <div className="tc-diff">
              <div className="tc-replay-actions">
                <Input
                  type="search"
                  value={text}
                  aria-label="Filter catalog changes"
                  placeholder="Search changes…"
                  onChange={(e) => {
                    search(e.target.value);
                    more(12);
                  }}
                />
                <Select
                  aria-label="Change type"
                  value={filter}
                  onChange={(e) => {
                    chooseFilter(e.target.value);
                    more(12);
                  }}
                >
                  <option value="semantic">Mechanics · {comparison.semantic.length}</option>
                  <option value="added">Added</option>
                  <option value="removed">Removed</option>
                  <option value="changed">Changed</option>
                  <option value="wording">Wording · {comparison.wordingOnly.length}</option>
                </Select>
              </div>
              {changes.slice(0, limit).map((row) => (
                <RecordDiff key={row.id} row={row} onInspect={onInspect} />
              ))}
              {!changes.length && <p>No changes match this filter.</p>}
              {changes.length > limit && (
                <Button variant="outline" onClick={() => more(limit + 12)}>
                  Show more changes
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
