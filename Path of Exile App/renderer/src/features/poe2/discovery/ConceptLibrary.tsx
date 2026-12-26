import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { canRebind, currentOptionChoices, optionLabels, settingsToReview } from './binding-model';
import { ArrowDownToLine, ArrowUpFromLine, BookMarked, Trash2 } from '@/components/ui/icons';
import { canAssume, factName, goals } from './explorer-model';
import { PieceArt } from './SourceSheet';
import { downloadText } from '../ForeignTransfer';
import type { Index } from '../../../../../calculation-engine/poe2/discovery/types';
import type { Poe2ReferenceData } from '../theory-data';
import {
  appendConceptToLatestStore,
  parseConceptExport,
  readConceptStore,
  rebindConceptOption,
  rebindConceptReference,
  removeConcept,
  replaceConcept,
  serializeConcept,
  writeConceptStore,
  type SavedConcept,
  type SavedQuery,
  type StoreSnapshot,
} from './concept-store';
import './library.css';

function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `concept-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}
function staleIds(concept: SavedConcept, knownIds: Set<string>) {
  const branchIds = Object.entries(concept.query.options ?? {})
    .filter(
      ([key, value]) =>
        (/^branch\d+$/u.test(key) || key === 'chosenDelivery') &&
        /^(unique|base|affix|skill|support|passive|class|ascendancy|augment|term|grant):/u.test(
          value,
        ),
    )
    .map(([, value]) => value);
  const referenced = [
    ...concept.pinnedIds,
    ...concept.query.seeds,
    ...concept.query.exclude,
    ...concept.query.assume,
    ...(concept.query.skillId ? [concept.query.skillId] : []),
    ...branchIds,
    ...Object.values(concept.variants).filter((value) =>
      /^(unique|base|affix|skill|support|passive|class|ascendancy|augment|term|grant):/u.test(
        value,
      ),
    ),
  ];
  return [...new Set(referenced)].filter(
    (id) => !knownIds.has(id) || (concept.query.assume.includes(id) && !canAssume(id)),
  );
}
function selectedReferenceIds(concept: SavedConcept) {
  return [
    ...new Set([
      ...concept.pinnedIds,
      ...concept.query.seeds,
      ...Object.entries(concept.query.options ?? {})
        .filter(([key]) => /^branch\d+$/u.test(key))
        .map(([, id]) => id),
      ...(concept.query.skillId ? [concept.query.skillId] : []),
    ]),
  ];
}
const modeNames: Record<string, string> = {
  forward: 'Follow what this enables',
  backward: 'Work back from a goal',
  connect: 'Connect selected pieces',
  missing: 'Find what is missing',
  solve: 'Solve a drawback',
  scaling: 'Find shared scaling',
  trigger: 'Explore triggers',
  remove: 'See what changes when a piece is removed',
};

export function ConceptLibrary({
  initialId = '',
  onChanges,
  query,
  revision,
  knownIds,
  onLoad,
  index,
  data,
}: {
  query: SavedQuery;
  revision: string;
  initialId?: string;
  onChanges: () => void;
  knownIds: Set<string>;
  onLoad: (query: SavedQuery) => void;
  index: Index;
  data: Poe2ReferenceData;
}) {
  const [snapshot, setSnapshot] = useState<StoreSnapshot>(readConceptStore);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState(initialId);
  const [message, setMessage] = useState('');
  const [rebindSearch, setRebindSearch] = useState<Record<string, string>>({});
  const [rebindChoices, setRebindChoices] = useState<Record<string, string>>({});
  const [deletePrompt, setDeletePrompt] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const knownRows = useMemo(() => [...knownIds].sort(), [knownIds]);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const active = snapshot.store.concepts.find((row) => row.id === selected);
  const notes = active ? (noteDrafts[active.id] ?? active.notes) : '';
  const activeRefs = active ? selectedReferenceIds(active) : [];
  const activeMissing = active ? staleIds(active, knownIds) : [];
  const activeStaleSettings = active ? settingsToReview(active.query, index, data) : [];
  const activeSettingCheckUnavailable = activeStaleSettings.some((row) => !row.choices);
  const [settingChoices, chooseSetting] = useState<Record<string, string>>({});
  const referenceName = (id: string) =>
    index.byId.get(id)?.name ?? (canAssume(id) ? factName(id) : id);

  const describeGoal = (key: string) =>
    key && (Object.hasOwn(goals, key) ? goals[key] : factName(key));
  const suggestedName = (
    query.question ||
    describeGoal(query.goal) ||
    query.seeds.map(referenceName).slice(0, 3).join(' + ') ||
    (query.skillId && referenceName(query.skillId)) ||
    'New concept ' + (snapshot.store.concepts.length + 1)
  ).slice(0, 120);
  const matching = filter.trim().toLocaleLowerCase();
  const entries = snapshot.store.concepts.filter(
    (row) =>
      !matching ||
      [
        row.name,
        row.notes,
        row.query.question,
        ...selectedReferenceIds(row).map(referenceName),
      ].some((value) => value.toLocaleLowerCase().includes(matching)),
  );
  const description = active && (active.query.question || describeGoal(active.query.goal));
  function save(value: SavedConcept, base = snapshotRef.current) {
    try {
      const next = writeConceptStore(replaceConcept(base.store, value), base);
      snapshotRef.current = next;
      setSnapshot(next);
      setFilter('');
      setSelected(value.id);
      setMessage(next.warning || 'Concept saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Concept could not be saved.');
    }
  }
  function saveCurrent(updateExisting: boolean) {
    const clean =
      updateExisting && active ? active.name : name.trim().slice(0, 120) || suggestedName;
    const saveId = updateExisting && active ? active.id : newId();
    save({
      id: saveId,
      name: clean,
      query: structuredClone(query),
      pinnedIds: [...new Set(query.seeds)],
      variants: { ...(query.options ?? {}) },
      assumptions: [...query.assume],
      exclusions: [...query.exclude],
      notes: updateExisting ? notes : '',
      revision,
      savedAt: Date.now(),
    });
    setName('');
  }
  function remove(id: string) {
    try {
      const next = writeConceptStore(
        removeConcept(snapshotRef.current.store, id),
        snapshotRef.current,
      );
      snapshotRef.current = next;
      setSnapshot(next);
      setSelected((current) => (current === id ? '' : current));
      setNoteDrafts((current) => {
        const copy = { ...current };
        delete copy[id];
        return copy;
      });
      setDeletePrompt('');
      setMessage(next.warning || 'Concept removed.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Concept could not be removed.');
    }
  }
  async function importFile(file: File) {
    try {
      if (file.size > 1024 * 1024) throw Error('Choose a concept file up to 1 MB.');
      const imported = parseConceptExport(await file.text());
      const copy = {
        ...imported,
        id: newId(),
        name: imported.name.slice(0, 108) + ' (imported)',
        savedAt: Date.now(),
      };
      const next = appendConceptToLatestStore(readConceptStore, writeConceptStore, copy);
      snapshotRef.current = next;
      setSnapshot(next);
      setFilter('');
      setSelected(copy.id);
      setMessage(next.warning || 'Concept imported.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Concept file could not be imported.');
    }
  }
  function rebind(oldId: string, nextId: string) {
    if (!active || !nextId) return;
    if (!canRebind(active.query, oldId, nextId, index, knownIds)) {
      setMessage(
        'That reference is no longer current. Search again and confirm a current reference.',
      );
      return;
    }
    try {
      const current = snapshotRef.current.store.concepts.find((row) => row.id === active.id);
      if (!current)
        throw Error('This concept changed while you were rebinding it. Select it again and retry.');
      const next = writeConceptStore(
        replaceConcept(snapshotRef.current.store, {
          ...rebindConceptReference(current, oldId, nextId),
          savedAt: Date.now(),
        }),
        snapshotRef.current,
      );
      snapshotRef.current = next;
      setSnapshot(next);
      setRebindChoices((current) => {
        const copy = { ...current };
        delete copy[oldId];
        return copy;
      });
      setMessage(
        next.warning ||
          `${referenceName(oldId)} rebound to ${referenceName(nextId)}. Notes and annotations were kept.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Reference could not be rebound.');
    }
  }
  function correctOption(key: string, value?: string) {
    if (!active) return;
    try {
      const current = snapshotRef.current.store.concepts.find((row) => row.id === active.id);
      if (!current)
        throw Error(
          'This concept changed while you were correcting it. Select it again and retry.',
        );
      const choices = currentOptionChoices(current.query, index, data, key);
      if (!choices || (value !== undefined && !choices.includes(value)))
        throw Error('Choose a setting from the current reference data.');
      const corrected = rebindConceptOption(current, key, value);
      const next = writeConceptStore(
        replaceConcept(snapshotRef.current.store, { ...corrected, savedAt: Date.now() }),
        snapshotRef.current,
      );
      snapshotRef.current = next;
      setSnapshot(next);
      chooseSetting({});
      setMessage(
        next.warning ||
          optionLabels[key] +
            (value ? ' updated to ' + value : ' cleared') +
            '. Other settings and notes were kept.',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Setting could not be corrected.');
    }
  }

  return (
    <section className="concept-library" aria-label="Saved theorycrafting concepts">
      <form
        className="concept-library-save"
        onSubmit={(event) => {
          event.preventDefault();
          saveCurrent(false);
        }}
      >
        <label htmlFor="concept-name">Name for new concept</label>
        <Input
          id="concept-name"
          value={name}
          maxLength={120}
          placeholder={suggestedName}
          onChange={(event) => setName(event.target.value)}
        />
        <Button size="sm" type="submit">
          <BookMarked size={14} />
          Save as new concept
        </Button>
      </form>
      {snapshot.warning && (
        <p className="concept-library-warning" role="status">
          {snapshot.warning}
        </p>
      )}
      {message && (
        <p className="concept-library-status" role="status">
          {message}
        </p>
      )}
      <div className="concept-library-layout">
        <div className="concept-library-navigator">
          {snapshot.store.concepts.length > 3 && (
            <Input
              type="search"
              value={filter}
              aria-label="Search saved concepts"
              placeholder="Search names, pieces or notes…"
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
          <ul aria-label="Saved concepts">
            {entries.map((row) => {
              const stale = staleIds(row, knownIds);
              const settings = settingsToReview(row.query, index, data);
              const count = selectedReferenceIds(row).length;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    aria-current={active?.id === row.id ? 'true' : undefined}
                    onClick={() => {
                      setSelected(row.id);
                      setDeletePrompt('');
                    }}
                  >
                    <strong>{row.name}</strong>
                    <small>
                      {count} references ·{' '}
                      {stale.length || settings.length
                        ? `${stale.length + settings.length} need review`
                        : row.revision === revision
                          ? 'current source'
                          : 'older source'}
                    </small>
                  </button>
                </li>
              );
            })}
            {!entries.length && (
              <li className="concept-library-empty">
                {matching ? 'No saved concepts match.' : 'No saved concepts yet.'}
              </li>
            )}
          </ul>
        </div>
        <article aria-label="Selected concept">
          {active ? (
            <>
              <header>
                <div>
                  <h4>{active.name}</h4>
                  <small>
                    {active.revision === revision
                      ? 'Sources up to date'
                      : 'Saved with an older catalog'}
                  </small>
                </div>
                <div>
                  <Button
                    size="sm"
                    disabled={
                      active.revision !== revision ||
                      activeMissing.length > 0 ||
                      activeStaleSettings.length > 0 ||
                      activeSettingCheckUnavailable
                    }
                    onClick={() => onLoad(structuredClone(active.query))}
                  >
                    Load query
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${active.name}`}
                    onClick={() =>
                      setDeletePrompt((current) => (current === active.id ? '' : active.id))
                    }
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </header>
              {deletePrompt === active.id && (
                <div
                  className="concept-library-confirm"
                  role="group"
                  aria-label={`Confirm deletion of ${active.name}`}
                >
                  <p>
                    Delete <strong>{active.name}</strong> and its saved query and notes?
                  </p>
                  <Button size="sm" variant="ghost" onClick={() => setDeletePrompt('')}>
                    Keep concept
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => remove(active.id)}>
                    Delete concept
                  </Button>
                </div>
              )}
              {active.revision !== revision && (
                <div className="concept-library-revision">
                  <p>
                    Records were saved against another source revision. Review the current
                    references and scoped settings before loading this query.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      activeMissing.length > 0 ||
                      activeStaleSettings.length > 0 ||
                      activeSettingCheckUnavailable
                    }
                    onClick={() => save({ ...active, revision, savedAt: Date.now() })}
                  >
                    Rebind to current revision
                  </Button>
                </div>
              )}
              {activeSettingCheckUnavailable && (
                <p className="concept-library-warning" role="status">
                  Current reference data is unavailable, so saved scoped settings cannot be checked
                  yet.
                </p>
              )}
              {(activeMissing.length > 0 || activeStaleSettings.length > 0) && (
                <p className="concept-library-warning" role="status">
                  Rebind every missing reference and correct stale settings before this concept can
                  be loaded.
                </p>
              )}
              {description && description !== active.name && (
                <p className="concept-library-summary">{description}</p>
              )}
              <p className="concept-library-intent">
                {active.query.intent} · {modeNames[active.query.mode] || 'Saved search'}
              </p>
              {(!!active.query.assume.length || !!active.query.exclude.length) && (
                <dl>
                  {!!active.query.assume.length && (
                    <div>
                      <dt>Assumed</dt>
                      <dd>{active.query.assume.map(factName).join(' · ')}</dd>
                    </div>
                  )}
                  {!!active.query.exclude.length && (
                    <div>
                      <dt>Excluded</dt>
                      <dd>{active.query.exclude.map(referenceName).join(' · ')}</dd>
                    </div>
                  )}
                </dl>
              )}
              {activeRefs.length > 0 && (
                <div className="concept-library-references">
                  <strong>Pieces</strong>
                  <ul>
                    {activeRefs.map((id) => (
                      <li key={id} title={id}>
                        {index.byId.has(id) && <PieceArt entity={index.byId.get(id)} />}
                        <span>{referenceName(id)}</span>
                        {!knownIds.has(id) && <small>Needs rebinding · {id}</small>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(activeMissing.length > 0 || activeStaleSettings.length > 0) && (
                <div className="concept-library-rebind">
                  <strong>Missing references and changed settings need deliberate review</strong>
                  {activeMissing.map((id) => {
                    const listId = `concept-rebind-${id.replace(/[^\p{L}\p{N}-]/gu, '-')}`;
                    const queryText = rebindSearch[id] ?? '';
                    const eligible = (next: string) =>
                      canRebind(active.query, id, next, index, knownIds);
                    const matches =
                      queryText.length >= 2
                        ? knownRows
                            .filter(
                              (next) =>
                                eligible(next) &&
                                (next.toLocaleLowerCase().includes(queryText.toLocaleLowerCase()) ||
                                  referenceName(next)
                                    .toLocaleLowerCase()
                                    .includes(queryText.toLocaleLowerCase())),
                            )
                            .slice(0, 40)
                        : [];
                    return (
                      <label key={id}>
                        <span>
                          <strong>{referenceName(id)}</strong>
                          <small>{id}</small>
                        </span>
                        <Input
                          aria-label={`Search current references to replace ${referenceName(id)}`}
                          list={listId}
                          value={queryText}
                          placeholder="Search names or paste an exact ID"
                          onChange={(event) => {
                            const value = event.target.value;
                            setRebindSearch((old) => ({ ...old, [id]: value }));
                            const exact = knownRows.filter(
                              (next) =>
                                eligible(next) &&
                                (next === value ||
                                  referenceName(next).toLocaleLowerCase() ===
                                    value.toLocaleLowerCase()),
                            );
                            setRebindChoices((old) => ({
                              ...old,
                              [id]: eligible(value) ? value : exact.length === 1 ? exact[0]! : '',
                            }));
                          }}
                        />
                        <datalist id={listId}>
                          {matches.map((next) => (
                            <option key={next} value={next}>
                              {referenceName(next)}
                            </option>
                          ))}
                        </datalist>
                        <small>
                          {rebindChoices[id]
                            ? referenceName(rebindChoices[id])
                            : matches.length
                              ? `${matches.length} suggestions · exact ID accepted`
                              : queryText.length >= 2
                                ? 'No matching current reference'
                                : 'Type two or more characters'}
                        </small>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!rebindChoices[id]}
                          onClick={() => rebind(id, rebindChoices[id]!)}
                        >
                          Confirm rebind
                        </Button>
                      </label>
                    );
                  })}
                  {activeStaleSettings.map(({ key, label, value, choices }) => (
                    <div className="concept-library-setting-rebind" key={key}>
                      <span>
                        <strong>{label}</strong>
                        <small>Saved value · {value}</small>
                      </span>
                      {choices && (
                        <>
                          {choices.length > 0 && (
                            <>
                              <Select
                                aria-label={
                                  'Choose current ' + label.toLowerCase() + ' for ' + active.name
                                }
                                value={settingChoices[active.id + ':' + key] ?? ''}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  chooseSetting((old) => ({
                                    ...old,
                                    [active.id + ':' + key]: value,
                                  }));
                                }}
                              >
                                <option value="">Select a current value</option>
                                {choices.map((choice) => (
                                  <option key={choice} value={choice}>
                                    {key === 'clause'
                                      ? (active.query.seeds
                                          .flatMap((id) => index.byId.get(id)?.clauses ?? [])
                                          .find((c) => c.id === choice)?.text ?? choice)
                                      : choice}
                                  </option>
                                ))}
                              </Select>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!choices.includes(settingChoices[active.id + ':' + key])}
                                onClick={() =>
                                  correctOption(key, settingChoices[active.id + ':' + key])
                                }
                              >
                                Confirm {label.toLowerCase()}
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => correctOption(key, undefined)}
                          >
                            Clear saved {label.toLowerCase()}
                          </Button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <label className="concept-library-note-edit">
                Notes
                <textarea
                  maxLength={8000}
                  value={notes}
                  onChange={(event) =>
                    setNoteDrafts((old) => ({ ...old, [active.id]: event.target.value }))
                  }
                  placeholder="Keep an open question or build note"
                />
              </label>
              <footer>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => save({ ...active, notes, savedAt: Date.now() })}
                >
                  Save notes
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadText(
                      `${active.name.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 60) || 'concept'}.json`,
                      serializeConcept(active),
                    )
                  }
                >
                  <ArrowDownToLine size={14} />
                  Export
                </Button>
              </footer>
              <details>
                <summary>Source revision and query updates</summary>
                <p>
                  Saved with <code>{active.revision}</code>
                </p>
                <p>
                  Current catalog <code>{revision}</code>
                </p>
                <Button size="sm" variant="outline" onClick={() => saveCurrent(true)}>
                  Update selected concept with current query
                </Button>
              </details>
            </>
          ) : (
            <p className="concept-library-empty">
              Choose a saved concept to review it, or save the current query as a new concept.
            </p>
          )}
        </article>
      </div>
      <div className="concept-library-import">
        <small>
          {snapshot.store.concepts.length}{' '}
          {snapshot.durable ? 'saved on this device' : 'available in this session'}
        </small>
        <Button size="sm" variant="ghost" onClick={onChanges}>
          Catalog changes
        </Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          <ArrowUpFromLine size={14} />
          Import concept copy
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
          event.target.value = '';
        }}
      />
    </section>
  );
}
