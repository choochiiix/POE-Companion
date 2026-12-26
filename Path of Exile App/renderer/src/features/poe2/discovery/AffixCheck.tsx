import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { affixPools } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { checkAffixEligibility } from '../../../../../calculation-engine/poe2/discovery/affixes.ts';
import type {
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';

export function AffixCheck({
  index,
  affix,
  query,
  connect,
}: {
  index: Index;
  affix: Entity;
  query: Query;
  connect: (base: Entity, affix: Entity, level: string) => void;
}) {
  const pools = useMemo(() => affixPools(index), [index]);
  const [filter, search] = useState('');
  const pinned = query.seeds.map((id) => index.byId.get(id)).find((e) => e?.kind === 'base');
  const [selected, choose] = useState(pinned?.rawId ?? '');
  const [level, enter] = useState(String(query.values?.['item:level'] ?? ''));
  const list = useMemo(
    () =>
      [...pools.basesById.values()].sort(
        (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      ),
    [pools],
  );
  const linked = useMemo(
    () => list.filter((e) => pools.linksByBaseId.get(e.rawId)?.has(affix.rawId)),
    [pools, list, affix],
  );
  const value = filter.trim().toLowerCase();
  const bases = value ? list.filter((base) => base.name.toLowerCase().includes(value)) : linked;
  const base = pools.basesById.get(selected);
  const result =
    base &&
    checkAffixEligibility(pools, base.rawId, affix.rawId, level ? Number(level) : undefined);
  const fits = result?.status === 'eligible';
  const uncertain = result?.status === 'item-level-unverified';
  return (
    <section className="tc-affix" aria-label="Modifier eligibility">
      <h4>Can this roll on my item?</h4>
      <p>
        {linked.length
          ? linked.length + ' bases list this modifier. Search any base to check it.'
          : 'No equipment base lists this exact modifier in the local data.'}
      </p>
      <div className="tc-affix-fields">
        <label>
          Find a base
          <Input
            type="search"
            placeholder="Base name…"
            value={filter}
            onChange={(e) => {
              search(e.target.value);
              choose('');
            }}
          />
        </label>
        <label>
          Item base
          <Select
            aria-label="Base for modifier"
            value={selected}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{bases.length ? 'Choose a base' : 'No base found'}</option>
            {base && !bases.includes(base) && <option value={base.rawId}>{base.name}</option>}
            {bases.map((e) => (
              <option key={e.id} value={e.rawId}>
                {e.name} · {e.slot}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Item level
          <Input
            type="number"
            min={1}
            max={100}
            placeholder="Unknown"
            value={level}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
      </div>
      {base && result && (
        <div role="status">
          <strong>
            {fits
              ? 'Pool and level match'
              : uncertain
                ? 'Check the item level'
                : result.status.includes('unverified')
                  ? 'Source incomplete'
                  : 'No match'}{' '}
            · {base.name}
          </strong>
          <p>
            {result.status === 'not-in-base-pool'
              ? 'This base does not list ' + affix.name + ' in its modifier pool.'
              : result.reason}
          </p>
          <small>
            {[
              result.affixType,
              result.family,
              result.requiredItemLevel != null
                ? 'Requires item level ' + result.requiredItemLevel
                : '',
              result.matchingWeightTags.join(', '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {fits && (
            <p>Confirm an open affix and roll. This check does not add the modifier to the item.</p>
          )}
          {fits && index.byEntity.has(affix.id) && (
            <Button size="sm" variant="outline" onClick={() => connect(base, affix, level)}>
              Explore this base and modifier
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
