import { useEffect, useMemo, useRef, useState } from 'react';
import { Gem, Sword } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Artwork } from '../Artwork';
import { PassiveArt } from '../canvas/SourceCard';
import { useCalculationData } from '../Comparison';
import type { Encounter } from '../advisor/types';
import { useLab } from '../intelligence/lab';
import { compareTrial } from './comparison';
import { appendTrialStep, moveTrial, type TrialHistory } from '../theory-lab/trial-history';
import type { Props } from '../platform';
import type { Poe2ReferenceData } from '../theory-data';
import type { Poe2EquipmentSlot } from '../character-model';
import { getEquippedItem } from '../character-model';
import { treeNodes } from '../theory-data';
import { materializePlan, sameEquippedInstance } from './plan-model';
import { grantOptions } from '../canvas/materialize-model';
import { TrialMetrics } from './TrialMetrics';
import { PassivePlan } from './PassivePlan';
import type { AttributeChoice } from '../tree-types';
import { TriggerSetup, TriggerSummary } from './TriggerSetup';
import { checkTrigger, type TriggerRoute, type TriggerChoices } from './trigger-setup';
import './plan.css';

type Inputs = {
  trigger?: TriggerRoute;
  encounter: Encounter;
  build: Props['build'];
  data: Poe2ReferenceData;
  pieces: string[];
  skillId?: string;
  initialSlots?: Record<string, Poe2EquipmentSlot>;
  supportIds?: string[];
  free: boolean;
  replaceId?: string;
  replacementIds?: string[];
  groupId?: string;
  grantKey?: string;
  skillLevel?: number;
  skillQuality?: number;
  supportSocketBudget?: number;
  target: 'boss' | 'clear';
  supportMetadata?: Record<
    string,
    { level?: number; quality?: number; socket?: number; statSetId?: string }
  >;
};

const grantName = (name: string) => [...new Set(name.split(' · '))].join(' · ');

export function PlanPreview({
  trigger,
  build,
  data,
  pieces,
  initialSlots,
  skillId,
  supportIds,
  free,
  replaceId,
  replacementIds,
  groupId,
  grantKey: suppliedGrantKey,
  skillLevel: suppliedSkillLevel,
  skillQuality: suppliedSkillQuality,
  supportMetadata: suppliedSupportMetadata,
  supportSocketBudget,
  target,
  encounter,
}: Inputs) {
  const lab = useLab();
  const calculation = useCalculationData();
  const proposedIds = useMemo(
    () => [...new Set([...pieces, ...(skillId ? [skillId] : []), ...(supportIds ?? [])])],
    [pieces, skillId, supportIds],
  );
  const proposedKey = JSON.stringify(proposedIds);
  const [selected, setSelected] = useState<string[]>(proposedIds);
  const [travelChoice, setTravelChoice] = useState<AttributeChoice>();
  const [travelOverrides, override] = useState<Record<string, AttributeChoice>>({});
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [itemSlots, setItemSlots] = useState<Record<string, Poe2EquipmentSlot>>(initialSlots ?? {});
  useEffect(() => setItemSlots(initialSlots ?? {}), [initialSlots]);
  const [replaceItemIds, setReplaceItemIds] = useState<string[]>([]);
  const [grantKey, setGrantKey] = useState('');
  const [skillLevel, setSkillLevel] = useState<number | undefined>(suppliedSkillLevel);
  const [skillQuality, setSkillQuality] = useState<number | undefined>(suppliedSkillQuality);
  const [supportMetadata, setSupportMetadata] = useState<
    Record<string, { level?: number; quality?: number; socket?: number; statSetId?: string }>
  >(suppliedSupportMetadata ?? {});
  const [socketPlan, setSocketPlan] = useState<TriggerChoices>({});
  const [trial, setTrial] = useState<TrialHistory>();
  const trialView = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDetailsElement>(null);
  const blockers = useRef<HTMLElement>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    setSelected(proposedIds);
    setReplaceItemIds([]);
    setChoices({});
    setTravelChoice(undefined);
    override({});
    setNotice('');
  }, [proposedKey]);
  useEffect(() => {
    setGrantKey(suppliedGrantKey ?? '');
    setSkillLevel(suppliedSkillLevel);
    setSkillQuality(suppliedSkillQuality);
    setSupportMetadata(suppliedSupportMetadata ?? {});
  }, [
    skillId,
    suppliedGrantKey,
    suppliedSkillLevel,
    suppliedSkillQuality,
    suppliedSupportMetadata,
  ]);
  const activeSkillId = skillId && selected.includes(skillId) ? skillId : undefined;
  const activeSupports = useMemo(
    () => (supportIds ?? []).filter((id) => selected.includes(id)),
    [selected, supportIds],
  );
  const activeWeaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  // The handoff allocates an id for a new skill. Reuse one for every preview
  // of that trial group so socket-only edits never appear to change identity.
  const newGroupId = useMemo(
    () => (skillId ? crypto.randomUUID() : undefined),
    [skillId, activeWeaponSet],
  );
  const skillGroups = Array.isArray(build.poe2Skills) ? build.poe2Skills : [];
  const existingSkillGroup = activeSkillId
    ? (skillGroups.find(
        (group: unknown) =>
          group &&
          typeof group === 'object' &&
          (group as Record<string, unknown>).skillId === activeSkillId &&
          ((group as Record<string, unknown>).weaponSet ?? 1) === activeWeaponSet &&
          (!groupId || (group as Record<string, unknown>).groupId === groupId),
      ) as Record<string, unknown> | undefined)
    : undefined;
  const existingSupportIds = new Set(
    Array.isArray(existingSkillGroup?.supports) ? (existingSkillGroup.supports as string[]) : [],
  );
  const allIds = proposedIds;
  const removing =
    replaceId && replacementIds?.some((id) => activeSupports.includes(id)) ? replaceId : undefined;
  const preview = useMemo(
    () =>
      materializePlan(build, data, allIds, {
        skillId: activeSkillId,
        supportIds: activeSupports,
        choices,
        travelChoice,
        travelOverrides,
        itemSlots,
        supportSocketBudget,
        replaceItemIds,
        replaceId: removing,
        groupId,
        newGroupId,
        grantKey: grantKey || undefined,
        skillLevel,
        skillQuality,
        supportMetadata,
        selectedIds: selected,
      }),
    [
      build,
      data,
      allIds,
      selected,
      activeSkillId,
      activeSupports,
      choices,
      travelChoice,
      travelOverrides,
      itemSlots,
      supportSocketBudget,
      replaceItemIds,
      removing,
      groupId,
      newGroupId,
      grantKey,
      skillLevel,
      skillQuality,
      supportMetadata,
    ],
  );
  const passiveById = useMemo(
    () => new Map(treeNodes(data.tree).map((node) => [node.id, node])),
    [data],
  );
  const stale = Boolean(trial && JSON.stringify(trial.base) !== JSON.stringify(build));
  const baseline = trial?.base ?? build;
  const candidate = trial && trial.cursor > 0 ? trial.steps[trial.cursor]?.build : undefined;
  const stagedTrigger = trial?.steps[trial.cursor]?.trigger;
  const socketCheck = useMemo(
    () =>
      trigger
        ? checkTrigger(trigger, socketPlan, preview.candidate, data, activeSkillId, groupId)
        : {},
    [trigger, socketPlan, preview.candidate, data, activeSkillId, groupId],
  );
  const triggerIssues =
    socketCheck.result?.blockers ?? (socketCheck.pending ? [socketCheck.pending] : []);
  const triggerPlan = socketCheck.result?.sidecar;
  const ready = preview.canStage && !triggerIssues.length;
  const previewChanged = Boolean(
    preview.candidate &&
      (triggerPlan || JSON.stringify(preview.candidate) !== JSON.stringify(build)),
  );
  const trialHasChanges = Boolean(
    candidate && trial && JSON.stringify(candidate) !== JSON.stringify(trial.base),
  );
  const comparison = useMemo(() => {
    if (!candidate || !calculation.data) return undefined;
    try {
      return compareTrial(baseline, candidate, calculation.data, encounter, target);
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [baseline, candidate, calculation.data, encounter, target]);
  const pending = preview.rejected.filter((r) => r.choice);
  const rejected = preview.rejected.filter((r) => !r.choice);
  const requirements = [
    ...new Set(pending.map((r) => (r.choice === 'grant' ? 'grant and part' : r.choice))),
  ];
  const template = preview.grants.find((row) => !grantKey || row.key === grantKey);
  const hasNewEdits = !!(
    candidate &&
    preview.candidate &&
    (JSON.stringify(candidate) !== JSON.stringify(preview.candidate) ||
      JSON.stringify(stagedTrigger) !== JSON.stringify(triggerPlan))
  );
  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
    setNotice('');
  }
  function startTrial() {
    if (!ready || !preview.candidate || !selected.length || !previewChanged || stale) return;
    const current = trial?.steps[trial.cursor]?.build ?? trial?.base ?? build;
    if (
      JSON.stringify(current) === JSON.stringify(preview.candidate) &&
      JSON.stringify(stagedTrigger) === JSON.stringify(triggerPlan)
    ) {
      setNotice('This selection produces no new build change.');
      return;
    }
    const initial = trial ?? { base: build, steps: [{ label: 'Baseline', build }], cursor: 0 };
    const label = preview.pieces
      .filter((piece) => piece.selected)
      .map((piece) => piece.name)
      .join(' · ');
    setTrial(appendTrialStep(initial, { label, build: preview.candidate, trigger: triggerPlan }));
    setNotice('Trial step staged. Your active build is unchanged.');
    requestAnimationFrame(() => trialView.current?.focus());
  }
  function undo() {
    if (!trial || trial.cursor <= 0) return;
    setTrial(moveTrial(trial, -1));
    setNotice('');
  }
  function discard() {
    setTrial(undefined);
    setNotice('');
  }
  function chooseCatalogBaseline() {
    const skill = data.skills?.gems?.find((row) => row.id === activeSkillId);
    if (!skill) return;
    const chosen = grantOptions(skill).find(
      (row) =>
        (!grantKey || grantKey === row.key) &&
        skill.skillDefinitions
          .find((definition) => definition.id === row.definitionId)
          ?.statSets.find((statSet) => statSet.id === row.statSetId)
          ?.levels.some((level) => level.level === 1),
    );
    if (!chosen) {
      setNotice('This gem has no pinned level 1 catalog baseline.');
      return;
    }
    setGrantKey(chosen.key);
    setSkillLevel(1);
    setSkillQuality(0);
    setNotice('Using ' + grantName(chosen.name) + ' at level 1 and 0% quality for this trial.');
  }
  function saveVariant() {
    if (!candidate || stale || !trialHasChanges) return;
    try {
      const name =
        typeof candidate.name === 'string'
          ? candidate.name + ' · Discovery trial'
          : 'Discovery trial';
      if (lab.create(name, candidate))
        setNotice('Saved as an independent Lab variant. Your active character was not changed.');
      else setNotice('The Lab variant could not be saved.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    }
  }
  const pieceNames = new Map(preview.pieces.map((piece) => [piece.id, piece.name]));
  return (
    <section className="poe2-plan-preview" aria-label="Candidate plan preview">
      <header>
        <div>
          <h3>Candidate plan</h3>
          <p>
            {free ? 'Blank character' : 'Captured character'} · Set {activeWeaponSet} ·{' '}
            {selected.length} of {proposedIds.length} pieces selected
          </p>
        </div>
        <span className="poe2-plan-state">
          {trial
            ? 'Trial step ' + trial.cursor
            : rejected.length
              ? 'Needs review'
              : pending.length || triggerIssues.length
                ? 'Setup needed'
                : previewChanged
                  ? preview.complete && !triggerPlan
                    ? 'Ready to try'
                    : 'Partial plan'
                  : 'No change'}
        </span>
      </header>
      <div className="poe2-plan-list" role="group" aria-label="Proposed plan pieces">
        {preview.pieces.map((piece) => (
          <label key={piece.id} className="poe2-plan-piece">
            <input type="checkbox" checked={piece.selected} onChange={() => toggle(piece.id)} />
            {piece.kind === 'node' && passiveById.get(piece.nodeId ?? piece.id) ? (
              <PassiveArt node={passiveById.get(piece.nodeId ?? piece.id)!} />
            ) : !piece.icon && (piece.kind === 'skill' || piece.kind === 'support') ? (
              <span className="tc-glyph" aria-hidden>
                {piece.kind === 'support' ? <Gem size={18} /> : <Sword size={18} />}
              </span>
            ) : (
              <Artwork
                name={piece.name}
                src={piece.icon}
                kind={
                  piece.kind === 'skill' ? 'skill' : piece.kind === 'support' ? 'support' : 'item'
                }
              />
            )}
            <span>
              <strong>{piece.name}</strong>
              <small>
                {piece.kind === 'unknown' ? 'Needs a source match' : piece.detail || piece.kind}
              </small>
            </span>
          </label>
        ))}
        {!preview.pieces.length && <p>No proposed entities were resolved from the selected IDs.</p>}
      </div>
      <PassivePlan
        preview={preview}
        nodes={passiveById}
        shared={travelChoice}
        onShared={(value) => {
          setTravelChoice(value);
          override({});
        }}
        onOverride={(id, value) =>
          override((previous) => {
            const next = { ...previous };
            if (value) next[id] = value;
            else delete next[id];
            return next;
          })
        }
      />
      {preview.choices.map((choice) => (
        <label key={choice.nodeId} className="poe2-plan-choice">
          {preview.pieces.find((piece) => (piece.nodeId ?? piece.id) === choice.nodeId)?.name ??
            'Passive route choice'}{' '}
          effect
          <SpringSelect
            aria-label={`Choose effect for ${preview.pieces.find((piece) => (piece.nodeId ?? piece.id) === choice.nodeId)?.name ?? 'passive node'}`}
            value={choices[choice.nodeId] ?? choice.selected ?? ''}
            disabled={preview.pieces.some(
              (piece) => piece.nodeId === choice.nodeId && piece.choiceId !== undefined,
            )}
            onChange={(event) =>
              setChoices((current) =>
                event.target.value
                  ? { ...current, [choice.nodeId]: Number(event.target.value) }
                  : Object.fromEntries(
                      Object.entries(current).filter(([id]) => id !== choice.nodeId),
                    ),
              )
            }
          >
            <option value="">Choose an exact effect</option>
            {choice.options.map((option) => (
              <option value={option.id} key={option.id}>
                {option.label}
              </option>
            ))}
          </SpringSelect>
        </label>
      ))}
      {activeSkillId && (
        <>
          <label className="poe2-plan-choice">
            Exact skill grant and part
            <SpringSelect
              aria-label="Choose exact skill grant and part"
              value={grantKey}
              onChange={(event) => setGrantKey(event.target.value)}
            >
              <option value="">Choose a grant and part</option>
              {preview.grants.map((grant) => (
                <option key={grant.key} value={grant.key}>
                  {grantName(grant.name)}
                </option>
              ))}
            </SpringSelect>
          </label>
          {!existingSkillGroup && (
            <div className="poe2-plan-gem-controls">
              <label className="poe2-plan-choice">
                Skill level
                <SpringSelect
                  aria-label="Choose explicit skill level"
                  value={skillLevel ?? ''}
                  onChange={(event) =>
                    setSkillLevel(event.target.value ? Number(event.target.value) : undefined)
                  }
                >
                  <option value="">Choose level</option>
                  {preview.skillLevels.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </SpringSelect>
              </label>
              <label className="poe2-plan-choice">
                Gem quality
                <SpringSelect
                  aria-label="Choose explicit skill quality"
                  value={skillQuality ?? ''}
                  onChange={(event) =>
                    setSkillQuality(
                      event.target.value === '' ? undefined : Number(event.target.value),
                    )
                  }
                >
                  <option value="">Choose quality</option>
                  {Array.from({ length: preview.skillMaxQuality + 1 }, (_, i) => i).map((value) => (
                    <option key={value} value={value}>
                      {value}%
                    </option>
                  ))}
                </SpringSelect>
              </label>
              {template && (
                <Button
                  size="sm"
                  variant="outline"
                  title={grantName(template.name)}
                  onClick={chooseCatalogBaseline}
                >
                  Use level 1 and 0% quality
                </Button>
              )}
              {template && !grantKey && (
                <small>Uses {grantName(template.name)}. You can change the part above.</small>
              )}
            </div>
          )}
        </>
      )}
      {preview.supportChoices
        .filter((support) => !existingSupportIds.has(support.id))
        .map((support) => (
          <div key={support.id} className="poe2-plan-support-controls">
            <strong>{support.name} · support setup</strong>
            <label className="poe2-plan-choice">
              Level
              <SpringSelect
                aria-label={`Choose ${support.name} level`}
                value={supportMetadata[support.id]?.level ?? ''}
                onChange={(event) =>
                  setSupportMetadata((current) => ({
                    ...current,
                    [support.id]: {
                      ...current[support.id],
                      level: event.target.value ? Number(event.target.value) : undefined,
                    },
                  }))
                }
              >
                <option value="">Choose level</option>
                {support.levels.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </SpringSelect>
            </label>
            <label className="poe2-plan-choice">
              Support part
              <SpringSelect
                aria-label={`Choose ${support.name} part`}
                value={supportMetadata[support.id]?.statSetId ?? ''}
                onChange={(event) =>
                  setSupportMetadata((current) => ({
                    ...current,
                    [support.id]: {
                      ...current[support.id],
                      statSetId: event.target.value || undefined,
                    },
                  }))
                }
              >
                <option value="">Choose part</option>
                {support.statSets.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.name}
                  </option>
                ))}
              </SpringSelect>
            </label>
            <label className="poe2-plan-choice">
              Quality
              <SpringSelect
                aria-label={`Choose ${support.name} quality`}
                value={supportMetadata[support.id]?.quality ?? ''}
                onChange={(event) =>
                  setSupportMetadata((current) => ({
                    ...current,
                    [support.id]: {
                      ...current[support.id],
                      quality: event.target.value === '' ? undefined : Number(event.target.value),
                    },
                  }))
                }
              >
                <option value="">Choose quality</option>
                {Array.from({ length: support.maxQuality + 1 }, (_, i) => i).map((value) => (
                  <option key={value} value={value}>
                    {value}%
                  </option>
                ))}
              </SpringSelect>
            </label>
            <label className="poe2-plan-choice">
              Socket
              <SpringSelect
                aria-label={`Choose ${support.name} socket`}
                value={supportMetadata[support.id]?.socket ?? ''}
                onChange={(event) =>
                  setSupportMetadata((current) => ({
                    ...current,
                    [support.id]: {
                      ...current[support.id],
                      socket: event.target.value ? Number(event.target.value) : undefined,
                    },
                  }))
                }
              >
                <option value="">Choose socket</option>
                {support.sockets.map((value) => (
                  <option key={value} value={value}>
                    Socket {value}
                  </option>
                ))}
              </SpringSelect>
            </label>
          </div>
        ))}
      {preview.itemChoices.map((choice) => (
        <div key={choice.itemId} className="poe2-plan-choice">
          {choice.slots.length > 1 && (
            <label>
              {preview.pieces.find((piece) => piece.id === choice.itemId)?.name ?? 'Proposed item'}{' '}
              slot
              <SpringSelect
                aria-label={`Choose equipment slot for ${preview.pieces.find((piece) => piece.id === choice.itemId)?.name ?? 'item'}`}
                value={itemSlots[choice.itemId] ?? choice.selected ?? ''}
                onChange={(event) =>
                  setItemSlots((current) => ({
                    ...current,
                    [choice.itemId]: event.target.value as Poe2EquipmentSlot,
                  }))
                }
              >
                <option value="">Choose a slot</option>
                {choice.slots.map((slot) => (
                  <option value={slot} key={slot}>
                    {slot}
                  </option>
                ))}
              </SpringSelect>
            </label>
          )}
          {(() => {
            const slot = itemSlots[choice.itemId] ?? choice.selected;
            const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
            const currentItem =
              slot === 'main-hand' || slot === 'off-hand'
                ? getEquippedItem(build, slot, set)
                : (build.equipment as Record<string, unknown> | undefined)?.[slot];
            const source = [...(data.catalog?.uniques ?? []), ...(data.catalog?.bases ?? [])].find(
              (item) => item.id === choice.itemId,
            );
            return currentItem &&
              typeof currentItem === 'object' &&
              source &&
              !sameEquippedInstance(currentItem as Record<string, unknown>, source) ? (
              <label className="poe2-plan-replace">
                <input
                  type="checkbox"
                  checked={replaceItemIds.includes(choice.itemId)}
                  onChange={(event) =>
                    setReplaceItemIds((value) =>
                      event.target.checked
                        ? [...value, choice.itemId]
                        : value.filter((id) => id !== choice.itemId),
                    )
                  }
                />{' '}
                Replace{' '}
                {String((currentItem as Record<string, unknown>).name ?? 'the equipped item')} in{' '}
                {slot?.replaceAll('-', ' ')}
              </label>
            ) : null;
          })()}
        </div>
      ))}
      {trigger && (
        <TriggerSetup
          route={trigger}
          choices={socketPlan}
          onChange={setSocketPlan}
          issues={triggerIssues}
          preview={stagedTrigger && !hasNewEdits ? undefined : triggerPlan}
        />
      )}
      {preview.replacement && (
        <p className="poe2-plan-replacement">
          Replacing the linked support <strong>{preview.replacement.name}</strong> in this exact
          skill group.
        </p>
      )}
      {preview.warnings.length > 0 && (
        <details className="poe2-plan-warning" open={preview.canStage && !preview.complete}>
          <summary>Check before equipping · {preview.warnings.length}</summary>
          <ul>
            {[...new Set(preview.warnings)].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <details className="poe2-plan-costs">
        <summary>Proposed costs and choices · {preview.costs.length}</summary>
        {preview.costs.length ? (
          <ul>
            {preview.costs.map((row, i) => (
              <li key={i}>{row}</li>
            ))}
          </ul>
        ) : (
          <p>No selected change.</p>
        )}
        <p>
          Replacing occupied slots requires confirmation. Passive point costs require a verified
          tree route.
        </p>
      </details>
      {pending.length > 0 && (
        <details className="poe2-plan-setup" ref={review}>
          <summary>Choose {requirements.join(', ')} to continue</summary>
          <ul>
            {pending.map((r, i) => (
              <li key={i}>
                <strong>{pieceNames.get(r.id)}</strong> · {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      {rejected.length > 0 && (
        <section
          className="poe2-plan-rejected"
          aria-label="Rejected changes"
          ref={blockers}
          tabIndex={-1}
        >
          <h4>Blocked changes</h4>
          <ul>
            {rejected.map((row, index) => (
              <li key={row.id + index}>
                <strong>{pieceNames.get(row.id) ?? 'Plan piece'}</strong> {row.reason}
                <details>
                  <summary>Source identity</summary>
                  <code>{row.id}</code>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trial && (
        <div ref={trialView} tabIndex={-1} className="poe2-plan-step" role="status">
          <strong>{trial.cursor ? 'Staged step ' + trial.cursor : 'Back at the baseline'}</strong>
          <span>{trial.steps[trial.cursor]?.label}</span>
          {stagedTrigger && <TriggerSummary plan={stagedTrigger} />}
          {stagedTrigger && (
            <p>
              Only the build can be saved as a Lab variant. The trigger plan stays in this session
              and is excluded from calculated metrics.
            </p>
          )}
          {(hasNewEdits || (candidate && !ready)) && (
            <small>Changes above are pending. Saving keeps the staged step shown here.</small>
          )}
        </div>
      )}
      <div className="poe2-plan-actions" data-first={!trial}>
        {!trial &&
          (pending.length || rejected.length || triggerIssues.length ? (
            <Button
              className="tc-review-setup"
              variant="outline"
              size="sm"
              onClick={(event) => {
                if (review.current) review.current.open = true;
                const step =
                  review.current?.querySelector('summary') ??
                  blockers.current ??
                  event.currentTarget
                    .closest('.poe2-plan-preview')
                    ?.querySelector<HTMLElement>('.tc-trigger-setup');
                step?.focus({ preventScroll: true });
                step?.scrollIntoView({ block: 'center' });
              }}
            >
              Review {pending.length || !rejected.length ? 'setup' : 'blockers'} ·{' '}
              {pending.length + rejected.length + triggerIssues.length}
            </Button>
          ) : (
            <span className="tc-review-setup">
              {ready && previewChanged ? 'Ready to try' : 'No change'}
            </span>
          ))}
        <Button
          size="sm"
          onClick={startTrial}
          disabled={
            !ready || !selected.length || !previewChanged || stale || (!!candidate && !hasNewEdits)
          }
        >
          Create isolated trial step
        </Button>
        {trial && (
          <>
            <Button size="sm" variant="outline" onClick={undo} disabled={trial.cursor <= 0}>
              Undo trial change
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setTrial(moveTrial(trial, 1));
                setNotice('');
              }}
              disabled={trial.cursor >= trial.steps.length - 1}
            >
              Redo trial change
            </Button>
            <Button size="sm" variant="outline" onClick={discard}>
              Discard trial
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={saveVariant}
              disabled={!candidate || !trialHasChanges || stale}
            >
              {stagedTrigger ? 'Save build only as Lab variant' : 'Save as Lab variant'}
            </Button>
          </>
        )}
      </div>
      {stale && (
        <p className="poe2-plan-warning" role="status">
          The supplied build changed after this trial began. This trial keeps its original snapshot.
          Discard it before staging against the new baseline.
        </p>
      )}
      {candidate && (
        <div className="poe2-plan-baseline">
          <strong>Compare the baseline and isolated trial</strong>
          <p>
            Step {trial!.cursor} against the captured baseline. Discard clears all unsaved changes.
          </p>
          <p>
            {target === 'boss' ? 'Boss question' : 'Mapping question'} · Captured Lab target with{' '}
            {encounter.enemy}% elemental and Chaos resistance · Character resistance penalty{' '}
            {encounter.penalty}%.
          </p>
          {!comparison ? (
            <p role="status">Numerical comparison is gated while calculation data loads.</p>
          ) : 'error' in comparison ? (
            <p role="status">Numerical comparison unavailable · {comparison.error}</p>
          ) : (
            <TrialMetrics comparison={comparison} />
          )}
        </div>
      )}
      {notice && (
        <p className="poe2-plan-notice" role="status">
          {notice}
        </p>
      )}
      {calculation.error && (
        <p className="poe2-plan-note">Calculation data · {calculation.error}</p>
      )}
    </section>
  );
}

export default PlanPreview;
