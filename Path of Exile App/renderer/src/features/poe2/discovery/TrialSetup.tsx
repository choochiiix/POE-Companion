import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type {
  Concept,
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { playableClasses } from './binding-model';
import type { Poe2ReferenceData } from '../theory-data';
import type { EquipmentOption } from './candidate-model';
import { PieceArt } from './SourceSheet';

export function WeaponPicker({
  options,
  value,
  onChange,
}: {
  options: EquipmentOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (!options.length) return null;
  const chosen = options.find((row) => row.id === value);
  return (
    <section className="tc-weapon-pick">
      <div>
        <strong>{chosen ? 'Added to preview' : 'Choose a weapon for this trial'}</strong>
        {chosen && (
          <Button variant="ghost" size="sm" onClick={() => onChange('')}>
            Remove
          </Button>
        )}
      </div>
      <p className="tc-help">
        Normal bases from the item library. These examples check delivery and equipment cost.
      </p>
      <div className="tc-options">
        {options.map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={value === row.id}
            onClick={() => onChange(value === row.id ? '' : row.id)}
          >
            <PieceArt entity={row.items[0]} />
            <span>
              <strong>{row.label}</strong>
              <small>{row.note}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function TreeSetup({
  concept,
  query,
  records,
  data,
  index,
  onChange,
}: {
  concept: Concept;
  query: Query;
  records: Entity[];
  data: Poe2ReferenceData;
  index: Index;
  onChange: (choices: Record<string, string>) => void;
}) {
  const required = records.find((e) => e.className && e.ascendancy);
  const needTree = records.some((e) => e.kind === 'passive');
  const attr = (key: string) => String(query.values?.['attribute:' + key] ?? '');
  const [draft, setDraft] = useState<Record<string, string>>({
    className: required?.className ?? query.className ?? '',
    ascendancy: required?.ascendancy ?? query.ascendancy ?? '',
    level: String(query.level ?? ''),
    strength: attr('strength'),
    dexterity: attr('dexterity'),
    intelligence: attr('intelligence'),
    points: query.points === undefined ? '' : String(query.points),
    ascPoints: query.ascPoints === undefined ? '' : String(query.ascPoints),
    weaponPoints: '',
  });
  const [applied, apply] = useState(false);
  const classes = playableClasses(index, data);
  const choice = classes.find((e) => e.name === draft.className);
  function edit(fields: Record<string, string>) {
    setDraft({ ...draft, ...fields });
    apply(false);
  }
  const route = concept.costs.find((line) => line.includes('connected route'));
  const summary = applied
    ? [draft.className, draft.ascendancy, draft.level ? 'Level ' + draft.level : '']
        .filter(Boolean)
        .join(' / ')
    : '';
  return (
    <details className="tc-tree-setup" open={needTree && !applied}>
      <summary>
        {applied
          ? 'Trial start · ' + (summary || 'Manual attributes')
          : needTree
            ? 'Set a starting class and point budgets'
            : 'Check character requirements'}
      </summary>
      {route && <p className="tc-help">{route}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (needTree && !draft.className) return;
          onChange({ ...draft });
          apply(true);
        }}
      >
        <div className="tc-form-grid">
          <label>
            Starting class
            <Select
              disabled={!!required || !!query.className}
              value={draft.className}
              onChange={(event) => edit({ className: event.target.value, ascendancy: '' })}
            >
              <option value="">Choose a class</option>
              {classes.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Trial ascendancy
            <Select
              disabled={!choice || !!required || !!query.ascendancy}
              value={draft.ascendancy}
              onChange={(event) => edit({ ascendancy: event.target.value })}
            >
              <option value="">None selected</option>
              {choice?.ascendancies.map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="tc-form-grid">
          {Object.entries({
            level: 'Level',
            strength: 'Strength',
            dexterity: 'Dexterity',
            intelligence: 'Intelligence',
          }).map(([key, label]) => (
            <label key={key}>
              {label}
              <Input
                type="number"
                min={key === 'level' ? 1 : 0}
                max={key === 'level' ? 100 : 100000}
                step={1}
                value={draft[key]}
                disabled={key === 'level' ? query.level !== undefined : attr(key) !== ''}
                onChange={(event) => edit({ [key]: event.target.value })}
                placeholder="Unknown"
              />
            </label>
          ))}
        </div>
        {needTree && (
          <div className="tc-form-grid tc-triple">
            {Object.entries({
              points: 'Passive points',
              ascPoints: 'Ascendancy points',
              weaponPoints: 'Per weapon set',
            }).map(([key, name]) => (
              <label key={key}>
                {name}
                <Input
                  type="number"
                  required
                  min={0}
                  max={500}
                  step={1}
                  value={draft[key]}
                  onChange={(event) => edit({ [key]: event.target.value })}
                  placeholder="Unspecified"
                />
              </label>
            ))}
          </div>
        )}
        <div className="tc-actions">
          <Button size="sm" variant="outline" disabled={needTree && !choice} type="submit">
            {needTree ? 'Use these budgets' : 'Check this setup'}
          </Button>
          <small>Blank values stay unknown. These inputs only affect this trial.</small>
        </div>
      </form>
    </details>
  );
}
