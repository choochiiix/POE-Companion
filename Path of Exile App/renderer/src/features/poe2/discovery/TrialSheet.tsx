import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { FlaskConical, Gem, ShieldCheck } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { EncounterDial } from '../theory-lab/EncounterDial';
import { signature, type Encounter } from '../theory-lab/encounter-dial-model';
import { groupCaveats } from './presentation';
import { ConceptAdvice } from '../advisor/ConceptAdvice';
import type { Build } from '../platform';
import type { Poe2ReferenceData } from '../theory-data';
import type {
  Concept,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import { materializePlan } from './plan-model';
import { triggerRoute } from './trigger-setup';
import { PlanPreview } from './PlanPreview';
import { WeaponPicker, TreeSetup } from './TrialSetup';
import { configuredTrial, stagedPieces, weaponOptions, planReferences } from './candidate-model';
import { deliveryChoices } from './delivery';
import { PieceArt } from './SourceSheet';
import { factName } from './explorer-model';

type Props = {
  index: Index;
  concept: Concept;
  query: Query;
  data: Poe2ReferenceData;
  build: Build;
  free: boolean;
  advice: boolean;
  initialChoice?: string;
  onChoose: (id: string) => void;
};
export function TrialSheet({
  index,
  concept: c,
  query,
  data,
  build,
  free,
  advice,
  initialChoice,
  onChoose,
}: Props) {
  const lab = useLab();
  const [localTarget, changeTarget] = useState<Encounter | undefined>(() =>
    free ? { penalty: 0, enemy: 0 } : undefined,
  );
  const encounter = localTarget ?? lab.encounter;
  const targetSignature = signature(encounter);
  const [adviceVisited, visitAdvice] = useState(advice);
  const [tab, setTab] = useState<'advice' | 'trial'>(advice ? 'advice' : 'trial');
  const choices = useMemo(() => deliveryChoices(index, c, query, data), [index, c, query, data]);
  const [choice, setChoice] = useState(
    initialChoice && choices.some((row) => row.entity.id === initialChoice)
      ? initialChoice
      : (choices[0]?.entity.id ?? ''),
  );
  const [offer, setProposal] = useState<{
    target: string;
    ids: string[];
    next: SkillGroupSave;
    replaceId?: string;
  }>();
  // A support package must be assessed against the current target before staging it.
  const proposal = offer?.target === targetSignature ? offer : undefined;
  const delivery = choices.find((row) => row.entity.id === choice);
  const skill = data.skills?.gems?.find((g) => g.id === delivery?.entity.rawId);
  const [weapon, pickWeapon] = useState('');
  const [setup, configure] = useState<Record<string, string>>({});
  const baseline = useMemo(() => configuredTrial(build, query, setup), [build, query, setup]);
  const weapons = useMemo(
    () => weaponOptions(index, c, delivery?.entity, query),
    [index, c, delivery, query],
  );
  const selectedWeapon = weapons.find((row) => row.id === weapon);
  function selectEquipment(id: string) {
    pickWeapon(id);
    setProposal(undefined);
  }
  const records = useMemo(() => c.pieces.flatMap((id) => index.byId.get(id) ?? []), [index, c]);
  const { retained, changes } = useMemo(() => planReferences(records, query), [records, query]);
  const isJewel = (e: (typeof changes)[number]) =>
    (e.kind === 'unique' || e.kind === 'base') &&
    (e.allowedSlots?.includes('jewel') || e.slot?.toLowerCase() === 'jewel');
  const unsupported = changes.filter(
    (e) =>
      e.selectable === false ||
      !['skill', 'support', 'passive', 'unique', 'base'].includes(e.kind) ||
      isJewel(e),
  );
  const unsupportedReason = (e: (typeof changes)[number]) =>
    isJewel(e)
      ? 'Jewel socket equipment is not supported by the character equipment model.'
      : e.selectable === false
        ? 'This exact source record is historical or unavailable for trial equipment.'
        : 'This source kind cannot be materialized as a character change.';
  const trigger = useMemo(() => triggerRoute(index, c, query, data), [index, c, query, data]);
  const others = records.filter(
    (e) =>
      e.kind === 'skill' &&
      e.id !== choice &&
      e.id !== trigger?.sourceEntity.id &&
      e.id !== trigger?.payloadEntity.id,
  );
  const pieces = useMemo(
    () => stagedPieces(changes, choice, selectedWeapon),
    [changes, choice, selectedWeapon],
  );
  const advicePieces = useMemo(() => pieces.map((id) => id.replace(/^passive:/, '')), [pieces]);
  const required = useMemo(
    () => records.filter((e) => e.kind === 'support').map((e) => e.rawId),
    [records],
  );
  const links = useMemo(
    () => unique([...required, ...(proposal?.ids ?? [])]),
    [proposal, required],
  );
  const gear = useMemo(() => {
    const items = [...changes, ...(selectedWeapon?.items ?? [])]
      .filter((e) => e.kind === 'unique' || e.kind === 'base')
      .map((e) => e.rawId);
    return items.length
      ? materializePlan(baseline, data, items, {
          replaceItemIds: items,
          itemSlots: selectedWeapon?.slots,
        })
      : undefined;
  }, [baseline, data, changes, selectedWeapon]);
  const limits = useMemo(
    () => ({
      sockets:
        query.sockets === undefined
          ? undefined
          : Math.max(
              0,
              query.sockets -
                required.filter((id) => !query.active?.includes('support:' + id)).length,
            ),
      encounter: query.encounter === 'boss' ? ('boss' as const) : ('clear' as const),
      forbid: query.forbid,
      exclude: query.exclude,
    }),
    [query, required],
  );
  const next = proposal?.next;
  const groupId =
    next?.groupId &&
    Array.isArray(build.poe2Skills) &&
    build.poe2Skills.some((g) => g && typeof g === 'object' && g.groupId === next.groupId)
      ? next.groupId
      : undefined;
  const initialGrant =
    query.skill === choice && query.definition && query.part
      ? query.definition + '|' + query.part
      : undefined;
  const grant =
    next?.skillDefinitionId && next?.statSetId
      ? String(next.skillDefinitionId) + '|' + String(next.statSetId)
      : initialGrant;
  const classChoice = records.find((e) => e.ascendancy);
  const itemCount = [...records, ...(selectedWeapon?.items ?? [])].filter(
    (e) => e.kind === 'unique' || e.kind === 'base',
  ).length;
  const open = unique([...c.missing.map(factName), ...groupCaveats(c.gaps)]);
  return (
    <section className="tc-trial">
      <div className="tc-actions">
        <Button variant="ghost" aria-pressed={tab === 'trial'} onClick={() => setTab('trial')}>
          <FlaskConical size={15} />
          Try changes
        </Button>
        <Button
          variant="ghost"
          aria-pressed={tab === 'advice'}
          onClick={() => {
            visitAdvice(true);
            setTab('advice');
          }}
        >
          <Gem size={15} />
          Support advice
        </Button>
        <EncounterDial trial={{ value: localTarget, onChange: changeTarget }} />
      </div>
      {offer && !proposal && (
        <p className="tc-warning" role="status">
          The target changed. Choose the support package again to review it for this encounter.
        </p>
      )}
      <div className="tc-delivery">
        <PieceArt entity={delivery?.entity} />
        <label>
          Proposed delivery skill
          <Select
            value={choice}
            onChange={(event) => {
              setChoice(event.target.value);
              onChoose(event.target.value);
              selectEquipment('');
            }}
          >
            <option value="">No delivery skill</option>
            {choices.map(({ entity }) => (
              <option key={entity.id} value={entity.id}>
                {entity.name}
              </option>
            ))}
          </Select>
        </label>
        <div>
          {delivery?.reasons.length
            ? delivery.reasons.join(' · ')
            : 'Choose a skill to check links and delivery.'}
        </div>
      </div>
      {choices.length > 1 && (
        <details>
          <summary>Alternative delivery skills</summary>
          <div className="tc-options">
            {choices
              .filter((row) => row.entity.id !== choice)
              .slice(0, 4)
              .map((row) => (
                <button
                  key={row.entity.id}
                  type="button"
                  onClick={() => {
                    setChoice(row.entity.id);
                    onChoose(row.entity.id);
                    selectEquipment('');
                  }}
                >
                  <PieceArt entity={row.entity} />
                  <span>
                    <strong>{row.entity.name}</strong>
                    <small>{row.reasons.join(' · ')}</small>
                  </span>
                </button>
              ))}
          </div>
        </details>
      )}
      <WeaponPicker options={weapons} value={weapon} onChange={selectEquipment} />
      {free && !build.tree ? (
        <TreeSetup
          query={query}
          concept={c}
          records={records}
          data={data}
          index={index}
          onChange={(values) => {
            configure(values);
            setProposal(undefined);
          }}
        />
      ) : (
        classChoice && (
          <p>
            <ShieldCheck size={14} /> Suggested access ·{' '}
            {[classChoice.className, classChoice.ascendancy].filter(Boolean).join(' / ')}. Confirm
            your class and budgets in Goals &amp; limits.
          </p>
        )
      )}
      {!!retained.length && (
        <p>Kept from your character · {retained.map((e) => e.name).join(', ')}</p>
      )}
      {others.length > 0 && (
        <p className="tc-warning">
          This trial covers one delivery group. The following additional skills require separate
          setup and will stay out of the trial · {others.map((e) => e.name).join(', ')}.
        </p>
      )}
      {unsupported.length > 0 ? (
        <div className="tc-warning">
          <strong>Some references cannot be staged</strong>
          <ul>
            {unsupported.map((e) => (
              <li key={e.id}>
                {e.name}
                {e.variant ? ' · ' + e.variant : ''} · {unsupportedReason(e)}
              </li>
            ))}
          </ul>
          <p>
            Select current supported equipment, or use a build feature that supports Jewel sockets.
          </p>
        </div>
      ) : (
        <>
          {adviceVisited && (
            <div hidden={tab !== 'advice'}>
              {!skill ? (
                <p>Choose a compatible active skill above to assess its support packages.</p>
              ) : !free && gear?.rejected.length ? (
                <div className="tc-warning">
                  <strong>Resolve the equipment for this proposal first</strong>
                  <ul>
                    {gear.rejected.map((r) => (
                      <li key={r.id + r.reason}>{r.reason}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ConceptAdvice
                  sandbox={free}
                  key={skill.id + '|' + weapon}
                  encounter={encounter}
                  onContextChange={() => setProposal(undefined)}
                  skill={skill}
                  data={data}
                  build={gear?.candidate ?? baseline}
                  pieces={advicePieces}
                  required={required}
                  limits={limits}
                  grant={initialGrant}
                  onTry={(ids, next, replaceId) => {
                    setProposal({ ids, next, replaceId, target: targetSignature });
                    setTab('trial');
                  }}
                />
              )}
            </div>
          )}
          <div hidden={tab !== 'trial'}>
            <PlanPreview
              trigger={trigger}
              pieces={pieces}
              build={baseline}
              data={data}
              initialSlots={selectedWeapon?.slots}
              free={free}
              skillId={skill?.id}
              supportIds={links}
              replaceId={proposal?.replaceId}
              replacementIds={proposal?.ids}
              groupId={groupId}
              grantKey={grant}
              skillLevel={next?.level ?? (query.skill === choice ? query.skillLevel : undefined)}
              skillQuality={next?.quality}
              supportMetadata={next?.supportMetadata}
              supportSocketBudget={query.sockets}
              target={limits.encounter}
              encounter={encounter}
            />
          </div>
        </>
      )}
      <details>
        <summary>Remaining requirements · {open.length}</summary>
        <p>
          {itemCount} equipment pieces in this proposal. Other slots retain their baseline or stay
          empty.
        </p>
        <ul>
          {open.map((gap) => (
            <li key={gap}>{gap}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
