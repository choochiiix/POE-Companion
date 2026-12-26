import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  BookMarked,
  CloseIcon,
  Compass,
  Pin,
  SearchIcon,
  Settings2,
  Sparkles,
  Undo2,
  Workflow,
} from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type {
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import {
  lookup,
  parseQuestion,
} from '../../../../../calculation-engine/poe2/discovery/phrasing.ts';
import { factName, goals, modes, modifyOptions } from './explorer-model';
import type { SavedQuery } from './concept-store';
import { PieceArt, kindLabel } from './SourceSheet';

type Props = {
  index: Index;
  state: SavedQuery;
  query: Query;
  onChange: (next: SavedQuery) => void;
  onRecord: (entity: Entity) => void;
  onSearch: (text: string) => void;
  onInspect: (id: string) => void;
  onScan: () => void;
  onBoard: () => void;
  onLibrary: () => void;
  onOptions: () => void;
  onReset: () => void;
  onUndo?: () => void;
  swapping?: Entity;
  onCancelSwap: () => void;
  scanning: boolean;
  restart: boolean;
};
export function QuestionBar(props: Props) {
  const { index, state, query, onChange, swapping } = props;
  const [text, edit] = useState('');
  const [open, show] = useState(false);
  const [cursor, select] = useState(-1);
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const input = text.trim();
  const rows = useMemo(() => (input && open ? lookup(index, input, 9) : []), [input, open, index]);
  const interpretation = useMemo(
    () => (input.length > 3 && open ? parseQuestion(input, index) : undefined),
    [index, input, open],
  );
  const isQuestion =
    !!interpretation &&
    (!!interpretation.query.goal ||
      interpretation.query.seeds.length > 1 ||
      interpretation.query.mode !== 'forward');
  const visible = !!input && open;
  useEffect(() => {
    if (swapping) {
      edit('');
      box.current?.focus();
    }
  }, [swapping]);
  useEffect(() => {
    if (cursor >= 0)
      document.getElementById(id + '-' + cursor)?.scrollIntoView({ block: 'nearest' });
  }, [cursor, id]);
  function clear() {
    edit('');
    show(false);
    select(-1);
  }
  function accept(entity?: Entity) {
    if (entity) props.onRecord(entity);
    else if (input) props.onSearch(input);
    clear();
    box.current?.focus({ preventScroll: true });
  }
  function submit() {
    if (!input) {
      show(false);
      box.current?.focus();
      return;
    }
    accept(rows[cursor] ?? (isQuestion ? undefined : rows[0]));
  }
  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        show(false);
        select(-1);
      } else if (swapping) props.onCancelSwap();
      return;
    }
    if (!input) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      show(true);
      select((c) =>
        event.key === 'ArrowDown' ? Math.min(rows.length - 1, c + 1) : Math.max(-1, c - 1),
      );
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }
  const blocked = [...state.exclude, ...(query.forbid ?? [])];
  const activeGoal = state.goal && (goals[state.goal] ?? factName(state.goal));
  const o = state.options ?? {};
  const limits = [
    o.encounter === 'boss' ? 'Boss' : '',
    state.skillId && index.byId.get(state.skillId)?.name,
    o.part ? 'Part · ' + o.part : o.definition ? 'Grant · ' + o.definition : '',
    o.skillLevel && 'Gem level ' + o.skillLevel,
    o.ascendancy || o.className,
    o.level && 'Level ' + o.level,
    o.set && 'Set ' + o.set,
    o.sockets && o.sockets + ' support sockets',
    o.itemLevel && 'Item level ' + o.itemLevel,
    o.maxPieces && o.maxPieces + ' extra pieces',
    o.closedSlots && o.closedSlots.split(',').length + ' closed slots',
    o.keep === 'no' ? 'Replacements allowed' : '',
    ...Object.entries({
      points: 'passive points',
      ascPoints: 'ascendancy points',
      weaponPoints: 'points per set',
      strength: 'Strength',
      dexterity: 'Dexterity',
      intelligence: 'Intelligence',
      frenzy: 'Frenzy',
      power: 'Power',
      endurance: 'Endurance',
      spirit: 'Spirit',
      enemyPower: 'enemy Power',
      energy: 'Energy',
      metaSockets: 'trigger sockets',
      augmentSockets: 'item sockets',
    }).map(([key, label]) => o[key] && o[key] + ' ' + label),
  ].filter(Boolean);
  return (
    <div className="tc-question">
      <div className="tc-entry">
        <div
          className="tc-autocomplete"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) show(false);
          }}
        >
          <div className="tc-input">
            <SearchIcon size={18} strokeWidth={1.8} aria-hidden />
            <Input
              ref={box}
              id="tc-question"
              type="text"
              role="combobox"
              maxLength={700}
              autoComplete="off"
              aria-expanded={visible}
              aria-autocomplete="list"
              aria-controls={visible ? id : undefined}
              aria-label="Search mechanics or ask a build question"
              aria-activedescendant={visible && cursor >= 0 ? id + '-' + cursor : undefined}
              value={text}
              placeholder={
                swapping
                  ? 'Replace ' + swapping.name + '…'
                  : state.seeds.length
                    ? 'Add another piece or ask a question…'
                    : 'Search gear, skills or a build question…'
              }
              onFocus={() => show(true)}
              onKeyDown={key}
              onChange={(event) => {
                edit(event.target.value);
                show(true);
                select(-1);
              }}
            />
            {input && (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Clear question"
                onClick={() => {
                  clear();
                  box.current?.focus();
                }}
              >
                <CloseIcon size={14} />
              </Button>
            )}
            <Button
              size="sm"
              variant={input ? 'default' : 'secondary'}
              onClick={submit}
              aria-label="Explore question"
            >
              <span>Explore</span>
              <ArrowRight size={15} />
            </Button>
          </div>
          {visible && (
            <div className="tc-hits" onMouseDown={(event) => event.preventDefault()}>
              {isQuestion && (
                <button className="tc-parsed" type="button" onClick={() => accept()}>
                  <Compass size={18} />
                  <span>
                    {interpretation.interpretation.join(' ') || modes[interpretation.query.mode!]}
                    {interpretation.unresolved.length > 0 && (
                      <small>Unresolved · {interpretation.unresolved.join(', ')}</small>
                    )}
                  </span>
                  <kbd>Enter</kbd>
                </button>
              )}
              <div role="listbox" aria-label="Matching local sources" id={id}>
                {rows.map((entry, i) => {
                  const nameMatch = entry.name.toLowerCase().includes(input.toLowerCase());
                  const clause =
                    !nameMatch &&
                    entry.clauses.find((c) => c.text.toLowerCase().includes(input.toLowerCase()));
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      id={id + '-' + i}
                      aria-selected={cursor === i}
                      tabIndex={-1}
                      onClick={() => accept(entry)}
                      onPointerMove={() => select(i)}
                    >
                      <PieceArt entity={entry} />
                      <span>
                        <strong>{entry.name}</strong>
                        <small>
                          {kindLabel(entry)}
                          {clause ? ' · ' + clause.text : ''}
                        </small>
                      </span>
                      <small>
                        {entry.selectable === false
                          ? 'Reference'
                          : index.byEntity.has(entry.id)
                            ? state.seeds.includes(entry.id)
                              ? 'Inspect'
                              : swapping
                                ? 'Swap'
                                : 'Pin'
                            : 'Source'}
                      </small>
                    </button>
                  );
                })}
              </div>
              {!rows.length && !isQuestion && (
                <p role="status">No source matches. Try a shorter modifier or choose a goal.</p>
              )}
            </div>
          )}
        </div>
        <Button
          variant="outline"
          className="tc-find"
          disabled={props.scanning}
          onClick={() => {
            clear();
            props.onScan();
          }}
        >
          <Sparkles size={15} />
          {props.restart ? 'Start over' : 'Find ideas'}
        </Button>
        <Button
          variant="ghost"
          onClick={props.onLibrary}
          title="Saved concepts"
          aria-label="Saved concepts"
        >
          <BookMarked size={16} />
          <span>Library</span>
        </Button>
        <Button
          variant="ghost"
          onClick={props.onBoard}
          title="Connection boards"
          aria-label="Connection boards"
        >
          <Workflow size={16} />
          <span>Boards</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="tc-settings"
          onClick={props.onOptions}
          aria-label={state.intent === 'Discover' ? 'Goals & limits' : state.intent + ' · limits'}
        >
          <Settings2 size={15} />
          <span>
            {state.intent === 'Discover' ? (
              <>
                <span className="tc-goals">Goals &amp; </span>Limits
              </>
            ) : (
              state.intent
            )}
          </span>
        </Button>
      </div>
      <div className="tc-context">
        <Select
          aria-label="Search direction"
          value={state.mode}
          onChange={(e) => onChange({ ...state, mode: e.target.value })}
        >
          {Object.entries(modes)
            .filter(([m]) => m !== 'remove' || state.mode === 'remove')
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </Select>
        <Select
          aria-label="Starting character"
          value={state.free ? 'free' : 'current'}
          onChange={(e) =>
            onChange(
              modifyOptions(
                { ...state, free: e.target.value === 'free', skillId: undefined },
                {
                  set: undefined,
                  part: undefined,
                  definition: undefined,
                  skillLevel: undefined,
                  className: undefined,
                  ascendancy: undefined,
                  points: undefined,
                  level: undefined,
                  ascPoints: undefined,
                  weaponPoints: undefined,
                  strength: undefined,
                  dexterity: undefined,
                  intelligence: undefined,
                  sockets: undefined,
                  energy: undefined,
                  metaSockets: undefined,
                  augmentSockets: undefined,
                  power: undefined,
                  endurance: undefined,
                  frenzy: undefined,
                  spirit: undefined,
                  keep: undefined,
                  normalChest: undefined,
                  closedSlots: undefined,
                },
              ),
            )
          }
        >
          <option value="free">Explore freely</option>
          <option value="current">Use current build</option>
        </Select>

        {props.onUndo && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={props.onUndo}
            title="Undo last query change"
            aria-label="Undo last query change"
          >
            <Undo2 size={14} />
          </Button>
        )}
        {(state.seeds.length > 0 ||
          activeGoal ||
          state.question ||
          blocked.length > 0 ||
          state.assume.length > 0 ||
          state.skillId ||
          state.options?.scan ||
          Object.keys(state.options ?? {}).length > 0) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clear();
              props.onReset();
            }}
          >
            Clear
          </Button>
        )}
      </div>
      {(state.seeds.length > 0 ||
        activeGoal ||
        blocked.length > 0 ||
        state.assume.length > 0 ||
        swapping ||
        query.preferWeapon ||
        o.clause ||
        limits.length > 0) && (
        <div className="tc-pins" aria-label="Current question">
          {swapping && (
            <button className="tc-chip" type="button" onClick={props.onCancelSwap}>
              Replacing {swapping.name} · cancel <CloseIcon size={12} />
            </button>
          )}
          {state.seeds.map((id) => {
            const e = index.byId.get(id);
            const name = e?.name ?? id;
            return (
              <span className="tc-chip" key={id}>
                <button
                  onClick={() => props.onInspect(id)}
                  type="button"
                  aria-label={'Inspect ' + name}
                >
                  <Pin size={12} />
                  {name}
                  {e?.variant && e.variant !== 'Current' ? ' · ' + e.variant : ''}
                </button>
                <button
                  aria-label={'Unpin ' + name}
                  onClick={() =>
                    onChange(
                      modifyOptions(
                        {
                          ...state,
                          seeds: state.seeds.filter((x) => x !== id),
                          mode:
                            state.seeds.length <= 2 && state.mode === 'connect'
                              ? 'forward'
                              : state.mode,
                        },
                        { clause: undefined },
                      ),
                    )
                  }
                  type="button"
                >
                  <CloseIcon size={13} />
                </button>
              </span>
            );
          })}
          {activeGoal && (
            <button
              className="tc-chip"
              type="button"
              onClick={() => onChange({ ...state, goal: '' })}
            >
              {activeGoal}
              <CloseIcon size={13} />
            </button>
          )}
          {state.options?.clause && (
            <button
              type="button"
              className="tc-chip"
              onClick={() => onChange(modifyOptions(state, { clause: undefined }))}
            >
              One modifier
              <CloseIcon size={13} />
            </button>
          )}
          {query.preferWeapon && (
            <button
              type="button"
              className="tc-chip"
              onClick={() => onChange(modifyOptions(state, { preferWeapon: undefined }))}
            >
              Unique weapon preferred
              <CloseIcon size={13} />
            </button>
          )}
          {!!limits.length && (
            <button
              type="button"
              className="tc-chip is-limits"
              onClick={props.onOptions}
              aria-label={'Edit limits · ' + limits.join(' · ')}
              title={limits.join(' · ')}
            >
              <Settings2 size={13} aria-hidden />
              {limits.slice(0, 3).join(' · ')}
              {limits.length > 3 ? ' · +' + (limits.length - 3) : ''}
            </button>
          )}
          {blocked.map((id) => (
            <button
              type="button"
              className="tc-chip is-out"
              key={'exclude' + id}
              onClick={() =>
                onChange(
                  modifyOptions(
                    { ...state, exclude: state.exclude.filter((x) => x !== id) },
                    { forbid: query.forbid?.filter((x) => x !== id).join(',') },
                  ),
                )
              }
            >
              Excluded · {index.byId.get(id)?.name ?? factName(id)}
              <CloseIcon size={13} />
            </button>
          ))}
          {state.assume.map((f) => (
            <button
              type="button"
              key={f}
              className="tc-chip is-assumed"
              onClick={() => onChange({ ...state, assume: state.assume.filter((x) => x !== f) })}
            >
              Assumed · {factName(f)}
              <CloseIcon size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
