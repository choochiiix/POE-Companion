import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { nodeText } from '../TreeNodeDetails';
import { PieceArt } from './SourceSheet';
import type { TriggerRoute, TriggerChoices } from './trigger-setup';
import type { IsolatedTriggerPlan } from './trigger-plan';

type Props = {
  route: TriggerRoute;
  choices: TriggerChoices;
  onChange: (v: TriggerChoices) => void;
  issues: string[];
  preview?: IsolatedTriggerPlan;
};
const qualities = (max: number) => Array.from({ length: max + 1 }, (_, n) => n);

export function TriggerSetup({ route, choices, onChange, issues, preview }: Props) {
  const spell = route.spells.find((option) => option.key === choices.part);
  function edit(patch: TriggerChoices) {
    onChange({ ...choices, ...patch });
  }
  function field(
    name: string,
    key: 'level' | 'quality' | 'sourceLevel' | 'sourceQuality' | 'sockets',
    values: number[],
    disabled = false,
  ) {
    const quality = key === 'quality' || key === 'sourceQuality';
    return (
      <label>
        {name}
        <SpringSelect
          aria-label={name}
          value={(key === 'sockets' ? route.sockets : undefined) ?? choices[key] ?? ''}
          disabled={disabled}
          onChange={(e) => edit({ [key]: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">Choose</option>
          {values.map((n) => (
            <option value={n} key={n}>
              {n}
              {quality ? '%' : ''}
            </option>
          ))}
        </SpringSelect>
      </label>
    );
  }
  const fallback = spell ?? route.spells[0]!;
  const starter = fallback.levels.includes(1) && route.host.levels.includes(1);
  return (
    <section className="tc-trigger-setup" aria-label="Socket a triggered spell" tabIndex={-1}>
      <label className="poe2-plan-piece">
        <input
          type="checkbox"
          checked={!choices.skip}
          onChange={() => edit({ skip: !choices.skip })}
        />
        <PieceArt entity={route.payloadEntity} />
        <span>
          <strong>
            Socket {route.payloadEntity.name} in {route.sourceEntity.name}
          </strong>
          <small>{route.owner.name} · Optional trial step</small>
        </span>
      </label>
      {choices.skip ? (
        <p>
          Only the selected build pieces will be tried. The triggered spell stays out of this step.
        </p>
      ) : (
        <>
          <div className="tc-trigger-fields">
            <label>
              Spell part
              <SpringSelect
                aria-label="Triggered spell part"
                value={spell?.key ?? ''}
                onChange={(e) => edit({ part: e.target.value, level: undefined })}
              >
                <option value="">Choose a part</option>
                {route.spells.map((s) => (
                  <option value={s.key} key={s.key}>
                    {[...new Set(s.name.split(' · '))].join(' · ')}
                  </option>
                ))}
              </SpringSelect>
            </label>
            {field('Spell level', 'level', spell?.levels ?? [], !spell)}
            {field('Spell quality', 'quality', qualities(route.spellMax))}
            {field(
              'Free spell sockets',
              'sockets',
              [0, 1, 2, 3, 4, 5],
              route.sockets !== undefined,
            )}
            {field('Trigger level', 'sourceLevel', route.host.levels)}
            {field('Trigger quality', 'sourceQuality', qualities(route.sourceMax))}
          </div>
          <div className="tc-actions">
            {starter && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  edit({
                    sourceLevel: 1,
                    sourceQuality: 0,
                    part: fallback.key,
                    level: 1,
                    quality: 0,
                  })
                }
              >
                Try both at level 1 and 0% quality
              </Button>
            )}
            <small>
              Levels and quality are trial assumptions. The spell and trigger stay in this session.
            </small>
          </div>
          {issues.map((line) => (
            <p className="tc-help" key={line}>
              {line}
            </p>
          ))}
          {preview && <TriggerSummary plan={preview} />}
        </>
      )}
    </section>
  );
}

export function TriggerSummary({ plan }: { plan: IsolatedTriggerPlan }) {
  const max = plan.energyThreshold;
  return (
    <div className="tc-trigger-summary">
      <strong>
        {plan.driver.name} → {plan.triggerSource.name} → {plan.payload.name}
      </strong>
      <p>
        {max ? max.value + ' maximum Energy' : 'Maximum Energy unknown'} · 1 of{' '}
        {plan.payload.availableSockets} spell{' '}
        {plan.payload.availableSockets === 1 ? 'socket' : 'sockets'} used · Set {plan.weaponSet}
      </p>
      <small>
        Conditional · Reaching maximum Energy spends it all. Hit frequency and time to trigger
        remain unknown.
      </small>
      <details>
        <summary>Check trigger conditions and costs</summary>
        <ul>
          {[...plan.prerequisites, ...plan.conditions, ...plan.costs].map((message, i) => (
            <li key={i}>{message}</li>
          ))}
        </ul>
        {max && <p>{nodeText(max.source)}</p>}
        <small>{plan.sourceRevision}</small>
      </details>
    </div>
  );
}
