import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { normalizeSupportCombatContext, supportContextConditions, type SupportCombatContext } from './support-combat-context';

export function SupportCombatContextFields({ value, onChange }: {
  value: SupportCombatContext;
  onChange: (context: SupportCombatContext) => void;
}) {
  const context = normalizeSupportCombatContext(value);
  return <details className="poe2-calc-breakdown">
    <summary>Conditional support context</summary>
    <p>Specify the state of the player, skill and target. Unknown states remain unresolved.</p>
    <div className="poe2-calc-scenario">
      {supportContextConditions.map(([key, label]) => <label key={key}>{label}
        <SpringSelect value={context[key] === undefined ? 'unknown' : context[key] ? 'yes' : 'no'}
          onChange={event => {
            const next = { ...context };
            if (event.target.value === 'unknown') delete next[key];
            else next[key] = event.target.value === 'yes';
            onChange(next);
          }}>
          <option value="unknown">Unknown</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </SpringSelect>
      </label>)}
      <label>Current Rage
        <Input type="number" min="0" step="1" value={context.rage ?? ''}
          onChange={event => {
            const raw = event.target.value;
            const next = { ...context };
            if (raw === '') delete next.rage;
            else {
              const rage = Number(raw);
              if (!Number.isSafeInteger(rage) || rage < 0) return;
              next.rage = rage;
            }
            onChange(next);
          }} />
      </label>
      {([['manaPercent', 'Current Mana (%)'], ['stunBuildup', 'Current Stun Buildup']] as const).map(([key, label]) =>
        <label key={key}>{label}<Input type="number" min="0" {...(key === 'manaPercent' ? { max: 100 } : {})}
          value={context[key] ?? ''} onChange={event => {
            const next = { ...context };
            if (event.target.value === '') delete next[key];
            else {
              const value = event.target.valueAsNumber;
              if (!Number.isFinite(value) || value < 0 || (key === 'manaPercent' && value > 100)) return;
              next[key] = value;
            }
            onChange(next);
          }} />
        </label>)}
      <label>Elemental ailments on target
        <Input type="number" min="0" step="1" value={context.elementalAilmentCount ?? ''} onChange={event => {
          const next = { ...context };
          if (event.target.value === '') delete next.elementalAilmentCount;
          else {
            const count = event.target.valueAsNumber;
            if (!Number.isSafeInteger(count) || count < 0) return;
            next.elementalAilmentCount = count;
          }
          onChange(next);
        }} />
      </label>
      <label>Corpses consumed by the selected support on this use
        <Input type="number" min="0" max="10" step="1" value={context.corpsesConsumedOnUse ?? ''}
          onChange={event => {
            const next = { ...context };
            if (event.target.value === '') delete next.corpsesConsumedOnUse;
            else {
              const count = event.target.valueAsNumber;
              if (!Number.isSafeInteger(count) || count < 0 || count > 10) return;
              next.corpsesConsumedOnUse = count;
            }
            onChange(next);
          }} />
      </label>
      {([
        ['priorChains', 'Projectile chains before this hit'],
        ['priorPierces', 'Enemies pierced before this hit'],
        ['enemyPoisonStacks', 'Poisons on target'],
        ['stationaryMs', 'Continuous stationary time at use and hit (ms)'],
        ['distinctCooldownSkillsInPast8Seconds', 'Different cooldown skills used in the past 8 seconds'],
        ['distinctSpellsCastInPast8Seconds', 'Different spells cast in the past 8 seconds'],
        ['secondsSinceDodgeOrTravel', 'Seconds since last Dodge Roll or Travel Skill'],
        ['secondsSinceLastSupportedCritical', 'Seconds since any linked skill last critically hit'],
        ['windDancerStacks', 'Wind Dancer stages (0 to 3)'],
        ['nearbyEnemies', 'Nearby enemies, including rare and unique'],
        ['nearbyRareOrUniqueEnemies', 'Nearby rare or unique enemies'],
        ['bellHitsTaken', 'Hits taken by this Tempest Bell (0 to 10)'],
        ['comboBeforeUse', 'Combo available before use'],
        ['heat', 'Crossbow Heat before use'],
      ] as const).map(([key, label]) => <label key={key}>{label}
        <Input type="number" min="0" step="1" value={context[key] ?? ''} onChange={event => {
          const next = { ...context };
          if (event.target.value === '') delete next[key];
          else {
            const count = event.target.valueAsNumber;
            if (!Number.isSafeInteger(count) || count < 0) return;
            if (key === 'bellHitsTaken' && count > 10) return;
            if (key === 'windDancerStacks' && count > 3) return;
            if (key === 'nearbyRareOrUniqueEnemies' && count > (context.nearbyEnemies ?? -1)) return;
            if (key === 'nearbyEnemies' && count < (context.nearbyRareOrUniqueEnemies ?? 0)) return;
            next[key] = count;
          }
          onChange(next);
        }} />
      </label>)}
    </div>
  </details>;
}
