import { useId, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import {
  normalizeComponent,
  type ComponentSelection,
} from '../../../../calculation-engine/poe2/components/source.ts';
import { nonCalculationReason } from '../../../../calculation-engine/poe2/components/restrictions.ts';
import {
  matchComponent,
  evaluateComponent,
  type ComponentCalculation,
} from '../../../../calculation-engine/poe2/components/registry.ts';
import type { ComponentSource } from '../../../../calculation-engine/poe2/components/rule.ts';
import { gemParts, qualityText } from './gem-card.ts';
import type { SkillGem } from './skills-types.ts';

function label(source: ComponentSource) {
  if (!source.section.endsWith('quality')) return source.text || source.ids.join(', ');
  const valuesById = Object.fromEntries(source.ids.map((id, i) => [id, source.raw[i]]));
  return (
    (source.section === 'quality' ? 'Quality contribution' : 'Additional quality') +
    ' · ' +
    (qualityText({ text: source.text, valuesById }, source.quality, undefined, source.base) ||
      source.ids.join(', '))
  );
}

const present = (n: number) => n.toLocaleString(undefined, { maximumSignificantDigits: 10 });

function Formula({ calculation }: { calculation: ComponentCalculation }) {
  const { equation, source } = calculation;
  const uid = useId();
  const [state, setState] = useState('');
  const [fields, setFields] = useState<string[]>(() => equation.inputs.map(() => ''));
  const inputs = fields.map((field) => (field.trim() ? Number(field) : NaN));
  const result = evaluateComponent(calculation, state === '' ? undefined : state === 'yes', inputs);
  return (
    <details className="poe2-component-rule">
      <summary>{label(source)}</summary>
      <p>{equation.scope}</p>
      <p>{equation.formula}</p>
      <details>
        <summary>Source values</summary>
        <p>
          {source.section} · line {source.index + 1} · {equation.operation}
        </p>
        {source.ids.map((id, index) => (
          <p key={id}>
            <code>{id}</code> ·{' '}
            {source.section.endsWith('quality')
              ? 'truncate(' + source.raw[index] + ' × ' + source.quality + ' / 1,000) = '
              : ''}
            {source.values[index]}
          </p>
        ))}
      </details>
      <div className="poe2-component-inputs">
        <label htmlFor={uid}>
          Does the stated condition apply?
          <SpringSelect
            id={uid}
            aria-label="Apply this component"
            value={state}
            onChange={(event) => setState(event.target.value)}
          >
            <option value="">Unspecified</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </SpringSelect>
        </label>
        {state === 'yes' &&
          equation.inputs.map(({ label, min, max, integer }, index) => (
            <label key={index}>
              {label}
              <Input
                type="number"
                placeholder="Unknown"
                min={min}
                max={max}
                step={integer ? 1 : 'any'}
                value={fields[index]}
                onChange={(event) => {
                  const next = event.target.value;
                  setFields((previous) => previous.map((old, i) => (i === index ? next : old)));
                }}
              />
            </label>
          ))}
      </div>
      <div role="status" className="poe2-component-result">
        {result.state === 'calculated' ? (
          <dl>
            {equation.outputs.map((name, index) => (
              <div key={index}>
                <dt>{name}</dt>
                <dd>{present(result.values[index])}</dd>
              </div>
            ))}
          </dl>
        ) : result.state === 'unconfirmed' ? (
          'Confirm the condition to evaluate this component.'
        ) : result.state === 'inactive' ? (
          'Inactive for this scenario.'
        ) : fields.includes('') ? (
          'Enter the missing values.'
        ) : (
          'These values fall outside the supported range or combination.'
        )}
      </div>
    </details>
  );
}

interface Props {
  gem: SkillGem;
  selection: ComponentSelection;
  preview?: boolean;
}

// Some gems have a visible child skill and a separate support definition.
// Other secondary effects intentionally have no public gem-card tab. Leave
// the gem's part selection and the saved build untouched while inspecting them.
export default function ComponentScenarios(props: Props) {
  return props.preview ? <CatalogPreview {...props} /> : <ComponentPanel {...props} />;
}

function CatalogPreview({ gem, selection }: Props) {
  const [choice, setChoice] = useState('');
  const [level, setLevel] = useState<number>();
  const uid = useId();
  const visible = new Set(gemParts(gem).map((p) => p.set));
  const alternatives = gem.skillDefinitions.flatMap((def) =>
    def.statSets
      .filter(
        (set) =>
          !visible.has(set) &&
          (def.id !== selection.definitionId || set.id !== selection.setId) &&
          (set.staticLines?.length ||
            set.qualityLines.length ||
            set.alternateQualityLines.length ||
            set.levels.some((r) => r.statLines.length)),
      )
      .map((set) => ({ def, set })),
  );
  const target = choice ? alternatives[Number(choice)] : undefined;
  const rows =
    target?.set.levels ??
    gem.skillDefinitions
      .find((d) => d.id === selection.definitionId)
      ?.statSets.find((s) => s.id === selection.setId)?.levels ??
    [];
  const pickLevel = !!target || gem.kind === 'support';
  // A preview of a distinct source has its own explicit level selector.
  const ownLevel = rows.some((r) => r.level === selection.level) ? selection.level : rows[0]?.level;
  const active = {
    ...selection,
    level: pickLevel ? (level ?? ownLevel ?? selection.level) : selection.level,
    definitionId: target?.def.id ?? selection.definitionId,
    setId: target?.set.id ?? selection.setId,
  };
  return (
    <>
      {(!!alternatives.length || (pickLevel && rows.length > 1)) && (
        <div className="poe2-component-inputs">
          {!!alternatives.length && (
            <label htmlFor={uid}>
              Formula source
              <SpringSelect
                id={uid}
                aria-label="Formula source"
                value={choice}
                onChange={(event) => {
                  setChoice(event.target.value);
                  setLevel(undefined);
                }}
              >
                <option value="">Current card</option>
                {alternatives.map(({ def, set }, index) => (
                  <option key={def.id + '/' + set.id} value={String(index)}>
                    {(def.supportRules ? 'Support effects' : 'Secondary effect') + ' · ' + set.id}
                  </option>
                ))}
              </SpringSelect>
            </label>
          )}
          {pickLevel && rows.length > 1 && (
            <label htmlFor={uid + '-level'}>
              Source level
              <SpringSelect
                id={uid + '-level'}
                aria-label="Source level"
                value={active.level}
                onChange={(event) => setLevel(Number(event.target.value))}
              >
                {rows.map((row) => (
                  <option key={row.level} value={row.level}>
                    {row.level}
                  </option>
                ))}
              </SpringSelect>
            </label>
          )}
        </div>
      )}
      <ComponentPanel key={JSON.stringify(active)} gem={gem} selection={active} preview />
    </>
  );
}

function ComponentPanel({ gem, selection, preview }: Props) {
  const [extra, setExtra] = useState(false);
  const def = gem.skillDefinitions.find((d) => d.id === selection.definitionId);
  const set = def?.statSets.find((s) => s.id === selection.setId);
  const additional = preview ? extra : selection.additional;
  const normalized = useMemo(
    () => normalizeComponent(gem, { ...selection, additional }),
    [gem, selection, additional],
  );
  if (!normalized) return <p>Check the gem, part, level and quality against the local snapshot.</p>;
  const formulas: ComponentCalculation[] = [];
  const other: ComponentSource[] = [];
  const information = new Set<string>();
  for (const source of normalized.sources) {
    if (source.section.endsWith('quality') && selection.quality === 0) continue;
    const informational = nonCalculationReason(source);
    if (informational) {
      information.add(informational);
      continue;
    }
    const calculation = matchComponent(source);
    if (calculation) formulas.push(calculation);
    else other.push(source);
  }
  return (
    <div>
      <p>
        {preview ? 'Catalog preview' : 'Selected build'} · {selection.setId} · level{' '}
        {selection.level} · {selection.quality}% quality
      </p>
      <p>
        Each formula isolates one effect. Supply amounts before that effect. These scenarios stay
        local to this view and do not change build totals, comparisons or rankings.
      </p>
      {preview && !!set?.alternateQualityLines.length && (
        <label className="poe2-component-toggle">
          <input
            type="checkbox"
            checked={extra}
            onChange={(event) => setExtra(event.target.checked)}
          />{' '}
          Preview Advanced Thaumaturgy
        </label>
      )}
      {selection.quality === 0 &&
        (!!set?.qualityLines.length || (additional && !!set?.alternateQualityLines.length)) && (
          <p>Increase gem quality to explore its additional effects.</p>
        )}
      {formulas.length ? (
        formulas.map((calculation) => (
          <Formula
            key={JSON.stringify([calculation.source, additional])}
            calculation={calculation}
          />
        ))
      ) : (
        <p>No separate formula is available for this selection.</p>
      )}
      {!!information.size && (
        <details className="poe2-component-rule">
          <summary>Display information</summary>
          {[...information].map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
        </details>
      )}
      {!!other.length && (
        <details className="poe2-component-rule">
          <summary>Other effects · {other.length}</summary>
          <p>
            These lines have no standalone scenario here. See the build breakdown and diagnostics
            for their status.
          </p>
          <ul>
            {other.map((s) => (
              <li key={s.section + s.index}>{label(s)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
