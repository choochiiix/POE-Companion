import { useState } from 'react';
import { developmentReference } from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight } from '@/components/ui/icons';
import type { Build } from '../platform';
import { EQUIPMENT_SLOTS } from '../character-model';
import { weaponSetsFor } from '../weaponSets';
import type { Poe2ReferenceData } from '../theory-data';
import type { Index } from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { playableClasses } from './binding-model';
import { elements } from '../../../../../calculation-engine/poe2/discovery/damage.ts';
import type { SavedQuery } from './concept-store';
import { defaultPieces, goals, intents, modifyOptions } from './explorer-model';

const help = {
  Discover: 'Look for a new interaction or a rare enabling rule.',
  Complete: 'Put the smallest useful additions and missing requirements first.',
  Solve: 'Find ways to address a drawback, including mitigation or recovery.',
  Experiment: 'Explore longer and less common paths with open conditions.',
  Budget: 'Prefer fewer changes and lower point and socket costs. Market prices are unknown.',
  Optimize:
    'Compare an eligible experiment with its baseline. General optimization is blocked by skill, support and Spirit coverage.',
};
type Props = {
  state: SavedQuery;
  data: Poe2ReferenceData;
  index: Index;
  build: Build;
  onChange: (next: SavedQuery) => void;
};
export function Limits({ state, data, index, build, onChange }: Props) {
  const [draft, setDraft] = useState(state);
  const o = draft.options ?? {};
  const change = (fields: Record<string, string | undefined>) =>
    setDraft((prev) => modifyOptions(prev, fields));
  const toggle = (key: string, value: string) => {
    const values = (o[key] ?? '').split(',').filter(Boolean);
    change({
      [key]: (values.includes(value) ? values.filter((v) => v !== value) : [...values, value]).join(
        ',',
      ),
    });
  };
  const classes = playableClasses(index, data);
  const selected = classes.find((c) => c.name === o.className);
  const skills = (data.skills?.gems ?? [])
    .filter((s) => s.kind === 'active' && s.selectable && !developmentReference(s.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const skillId = draft.skillId ?? draft.seeds.find((id) => id.startsWith('skill:'));
  const skill = skills.find((s) => 'skill:' + s.id === skillId);
  const definition =
    skill?.skillDefinitions.find((d) => d.id === o.definition) ??
    skill?.skillDefinitions.find((d) => d.primary) ??
    skill?.skillDefinitions[0];
  const part = definition?.statSets.find((p) => p.id === o.part) ?? definition?.statSets[0];
  function number(key: string, label: string, max = 500, min = 0) {
    return (
      <label key={key}>
        {label}
        <Input
          type="number"
          placeholder="Unspecified"
          value={o[key] ?? ''}
          max={max}
          min={min}
          onChange={(event) => change({ [key]: event.target.value })}
        />
      </label>
    );
  }
  return (
    <form
      className="tc-limits"
      onSubmit={(event) => {
        event.preventDefault();
        const mode =
          draft.intent === 'Solve'
            ? 'solve'
            : draft.intent === 'Complete' && draft.mode === 'forward'
              ? 'missing'
              : draft.goal.startsWith('trigger:')
                ? 'trigger'
                : draft.goal && !draft.seeds.length
                  ? 'backward'
                  : draft.mode;
        onChange({ ...draft, mode });
      }}
    >
      <div className="tc-form-grid">
        <label>
          Outcome
          <Select
            value={draft.goal}
            onChange={(event) => setDraft({ ...draft, goal: event.target.value })}
          >
            {Object.entries(goals).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
            {!!draft.goal && !Object.hasOwn(goals, draft.goal) && (
              <option value={draft.goal}>{draft.goal}</option>
            )}
          </Select>
        </label>
        <label>
          Rank for
          <Select
            value={draft.intent}
            onChange={(event) => setDraft({ ...draft, intent: event.target.value })}
          >
            {intents.map((value) => (
              <option value={value} key={value}>
                {value}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p className="tc-help">{help[draft.intent as keyof typeof help]}</p>
      <div className="tc-form-grid tc-triple">
        <label>
          Enemy
          <Select
            value={o.encounter ?? 'clear'}
            onChange={(event) => change({ encounter: event.target.value })}
          >
            <option value="clear">Clearing</option>
            <option value="boss">Boss</option>
          </Select>
        </label>
        <label>
          Weapon set
          <Select
            value={o.set ?? String(draft.free ? 1 : (build.weaponSet ?? 1))}
            onChange={(event) => change({ set: event.target.value })}
          >
            {weaponSetsFor(draft.free ? {} : build).map((n) => (
              <option key={n} value={n}>
                {'Set ' + n}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Extra pieces
          <Select
            value={o.maxPieces ?? String(defaultPieces(draft))}
            onChange={(event) => change({ maxPieces: event.target.value })}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {String(n)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <label className="tc-check">
        <input
          type="checkbox"
          checked={o.preferWeapon === 'yes'}
          onChange={(e) => change({ preferWeapon: e.target.checked ? 'yes' : undefined })}
        />
        Prefer a unique weapon when one fits
      </label>
      {!draft.free && (
        <label className="tc-check">
          <input
            type="checkbox"
            checked={o.keep !== 'no'}
            onChange={(e) => change({ keep: e.target.checked ? undefined : 'no' })}
          />
          Keep currently equipped gear
        </label>
      )}
      <details open={!!skill}>
        <summary>Active skill, grant and part</summary>
        <div className="tc-form-grid">
          <label>
            Delivery skill
            <Select
              value={skillId ?? ''}
              onChange={(e) =>
                setDraft(
                  modifyOptions(
                    { ...draft, skillId: e.target.value || undefined },
                    {
                      definition: undefined,
                      part: undefined,
                      skillLevel: undefined,
                      clause: undefined,
                    },
                  ),
                )
              }
            >
              <option value="">No fixed skill</option>
              {skills.map((s) => (
                <option key={s.id} value={'skill:' + s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </label>
          {skill && (
            <label>
              Grant
              <Select
                value={o.definition ?? ''}
                onChange={(e) =>
                  change({
                    definition: e.target.value,
                    part: undefined,
                    skillLevel: undefined,
                    clause: undefined,
                  })
                }
              >
                <option value="">Use selected grant</option>
                {skill.skillDefinitions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.displayName || d.id}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {definition && (
            <label>
              Skill part
              <Select
                value={o.part ?? ''}
                onChange={(e) =>
                  change({
                    part: e.target.value,
                    definition: definition.id,
                    skillLevel: undefined,
                    clause: undefined,
                  })
                }
              >
                <option value="">Use selected part</option>
                {definition.statSets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label || d.id}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {part && (
            <label>
              Gem level
              <Select
                value={o.skillLevel ?? ''}
                onChange={(e) => change({ skillLevel: e.target.value, clause: undefined })}
              >
                <option value="">Use selected level</option>
                {part.levels.map((l) => (
                  <option key={l.level} value={String(l.level)}>
                    {'Level ' + l.level}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
      </details>
      <details>
        <summary>Character and point limits</summary>
        <div className="tc-form-grid tc-triple">
          {draft.free && (
            <>
              <label>
                Class
                <Select
                  value={o.className ?? ''}
                  onChange={(event) =>
                    change({ className: event.target.value, ascendancy: undefined })
                  }
                >
                  <option value="">Any class</option>
                  {classes.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </Select>
              </label>
              <label>
                Ascendancy
                <Select
                  value={o.ascendancy ?? ''}
                  onChange={(event) => change({ ascendancy: event.target.value })}
                  disabled={!selected}
                >
                  <option value="">Any ascendancy</option>
                  {selected?.ascendancies.map((a) => (
                    <option key={a.id}>{a.name}</option>
                  ))}
                </Select>
              </label>
              {number('level', 'Level', 100, 1)}
              {['strength', 'dexterity', 'intelligence'].map((k) =>
                number(k, k[0].toUpperCase() + k.slice(1), 100000),
              )}
            </>
          )}
          {number('points', 'Passive points')}
          {draft.free && number('ascPoints', 'Ascendancy points')}
          {draft.free && number('weaponPoints', 'Points per weapon set')}
          {number('sockets', 'Open support sockets', 5)}
          {draft.seeds.some((id) => id.startsWith('base:')) &&
            number('itemLevel', 'Base item level', 100, 1)}
        </div>
        {draft.free && (
          <p className="tc-help">
            For a tree trial, set a class and all three point budgets. Blank values stay unknown.
          </p>
        )}
      </details>
      <details>
        <summary>Charges, Spirit and trigger setup</summary>
        <p className="tc-help">
          Set what you have for one event. Unspecified values stay unknown. A charge count gives no
          guarantee of another use.
        </p>
        <div className="tc-form-grid tc-triple">
          {number('frenzy', 'Frenzy charges', 100)}
          {number('endurance', 'Endurance charges', 100)}
          {number('power', 'Power charges', 100)}
          {number('spirit', 'Free Spirit', 100000)}
          {number('augmentSockets', 'Open item sockets', 40)}
          {number('enemyPower', 'Enemy Power', 100000)}
        </div>
        <fieldset>
          <legend>Fire Spell on Hit</legend>
          <div className="tc-form-grid">
            {number('energy', 'Stored Energy', 100000)}
            {number('metaSockets', 'Free spell sockets', 5)}
          </div>
        </fieldset>
        <p className="tc-help">
          A positive Energy amount alone cannot prove that the spell is ready. Check the maximum for
          your socketed spells.
        </p>
      </details>
      <details>
        <summary>Open equipment slots and excluded ailments</summary>
        <fieldset>
          <legend>Open slots</legend>
          <div className="tc-checkboxes">
            {EQUIPMENT_SLOTS.map((row) => (
              <label className="tc-check" key={row.key}>
                <input
                  type="checkbox"
                  checked={!o.closedSlots?.split(',').includes(row.key)}
                  onChange={() => toggle('closedSlots', row.key)}
                />
                {row.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Exclude from paths</legend>
          <div className="tc-checkboxes">
            {elements.map((key) => (
              <label className="tc-check" key={key}>
                <input
                  type="checkbox"
                  checked={!!o.forbid?.split(',').includes('state:' + key)}
                  onChange={() => toggle('forbid', 'state:' + key)}
                />
                {key[0].toUpperCase() + key.slice(1)}
              </label>
            ))}
          </div>
        </fieldset>
      </details>
      <footer>
        <Button type="submit">
          Apply to search
          <ArrowRight size={15} />
        </Button>
      </footer>
    </form>
  );
}
