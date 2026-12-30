import { useMemo, useState } from 'react';
import { conceptPieces } from '../advisor/concept-sources';
import { supportSockets } from '../skills-model';
import { pairingConflict } from '../interactions';
import { checkLink } from '../advisor/links';
import { activeProfile } from '../advisor/profile';
import { prepareSkill } from '../advisor/setup';
import type { CardRef } from '../canvas/types';
import type { ItemRecord, Poe2ReferenceData, SkillRecord } from '../theory-data';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';

export const neutralEncounter = { enemy: 0, penalty: 0 };
type Setup = { group: SkillGroupSave; picks: CardRef[]; focus?: string };
type History = { steps: Setup[]; cursor: number };

function start(skill: SkillRecord): Setup | undefined {
  const group = prepareSkill([], skill, 1)?.[0];
  return group && { group, picks: [], focus: undefined };
}

export const pickLimit = 24;

// A plan has no character fields. Switching character, weapon set or research tab cannot
// replace it. Only an explicit handoff can copy any of these references out of the sandbox.
export function useSandbox(
  skill: SkillRecord | undefined,
  supports: SkillRecord[],
  data?: Poe2ReferenceData,
) {
  const [plans, setPlans] = useState<Map<string, History>>(() => new Map());
  const initial = useMemo(() => skill && start(skill), [skill]);
  const history = skill && plans.get(skill.id);
  const current = history ? history.steps[history.cursor] : initial;
  const group = current?.group;
  const draft = useMemo(() => ({ poe2Skills: group ? [group] : [] }), [group]);
  const profile = useMemo(
    () => (skill && group ? activeProfile(skill, group, draft, 'sandbox') : undefined),
    [skill, group, draft],
  );

  const options = useMemo(() => {
    if (!data || !skill || !current?.picks.length) return [];
    const sources = current.picks.map((pick) => {
      const item =
        pick.kind === 'unique' && data.catalog?.uniques?.find((row) => row.id === pick.sourceId);
      return item && item.variantId ? pick.sourceId + '@' + item.variantId : pick.sourceId;
    });
    return conceptPieces({}, data, sources).filter(
      (source) => !source.item || !pairingConflict(skill, source.item),
    );
  }, [skill, data, current?.picks]);
  const pieces = useMemo(() => {
    const match = options.find(
      (row) => row.id === current?.focus || (!!current?.focus && row.item?.id === current.focus),
    );
    return match ? [match.id] : [];
  }, [options, current?.focus]);

  function save(id: string, next: History) {
    setPlans((old) => new Map(old).set(id, next));
  }
  function append(id: string, current: Setup, changes: Partial<Setup>) {
    const history = plans.get(id);
    const steps = history ? history.steps.slice(0, history.cursor + 1) : [current];
    steps.push({ ...current, ...changes });
    if (steps.length > 30) steps.splice(1, 1);
    save(id, { steps, cursor: steps.length - 1 });
  }
  function change(changes: Partial<Setup>) {
    if (skill && current) append(skill.id, current, changes);
  }
  // Hand a research pairing to the sandbox as a single undoable change. Recheck the
  // actual plan, since other supports may have changed since the suggestion was made.
  function tryPairing(target: SkillRecord, item?: ItemRecord, support?: SkillRecord) {
    const saved = plans.get(target.id);
    const setup = saved ? saved.steps[saved.cursor] : start(target);
    if (!setup) return 'This skill has no available sandbox setup.';
    const next = { ...setup };
    if (item) {
      if (!setup.picks.some(row => row.kind === 'unique' && row.sourceId === item.id)) {
        if (setup.picks.length >= pickLimit) return 'Remove an item from this skill’s shortlist first.';
        next.picks = [...setup.picks, { kind: 'unique', sourceId: item.id, title: item.name }];
      }
      next.focus = item.id;
    }
    if (support && !setup.group.supports?.includes(support.id)) {
      const host = activeProfile(target, setup.group, { poe2Skills: [setup.group] }, 'sandbox');
      const check = checkLink(host, support, supports, data?.skills?.skillTypes ?? []);
      if (!check.next || check.state !== 'eligible') return check.reasons.join(' ') || 'This link is unavailable in the current plan.';
      next.group = check.next;
    }
    if (next.picks !== setup.picks || next.group !== setup.group || next.focus !== setup.focus)
      append(target.id, setup, next);
    return '';
  }
  function move(by: number) {
    if (!history || !skill || !history.steps[history.cursor + by]) return;
    save(skill.id, { ...history, cursor: history.cursor + by });
  }
  function toggleLink(id: string, socket?: number) {
    if (!profile || !group) return 'Choose a skill first.';
    if (group.supports?.includes(id)) {
      const metadata = { ...group.supportMetadata };
      delete metadata[id];
      change({
        group: {
          ...group,
          supports: group.supports.filter((link) => link !== id),
          supportMetadata: metadata,
        },
      });
      return '';
    }
    const gem = supports.find((row) => row.id === id);
    if (!gem) return 'Support source unavailable.';
    const check = checkLink(profile, gem, supports, data?.skills?.skillTypes ?? []);
    if (!check.next || check.state !== 'eligible')
      return check.reasons.join(' ') || 'Check this link’s source rules.';
    // The evaluator chooses the first free socket. Preserve an explicit empty socket
    // selection without changing the grant, level or compatibility decision.
    if (socket !== undefined) {
      const slots = supportSockets(group.supports ?? [], group.supportMetadata);
      const metadata = check.next.supportMetadata;
      if (slots[socket - 1] !== '' || !metadata?.[id]) return 'Choose an empty support socket.';
      change({ group: { ...check.next, supportMetadata: {
        ...metadata, [id]: { ...metadata[id], socket },
      } } });
    } else change({ group: check.next });
    return '';
  }
  function togglePick(pick: CardRef) {
    if (!current) return;
    const rest = current.picks.filter(
      (row) => row.kind !== pick.kind || row.sourceId !== pick.sourceId,
    );
    const removed = rest.length < current.picks.length;
    if (!removed && current.picks.length >= pickLimit) return;
    const focused = options.find((row) => row.id === pieces[0]);
    const clear =
      removed && (current.focus === pick.sourceId || focused?.item?.id === pick.sourceId);
    change({ picks: removed ? rest : [...rest, pick], focus: clear ? undefined : current.focus });
  }
  const plan = skill &&
    current &&
    profile && {
      skill,
      profile,
      draft,
      options,
      pieces,
      ...current,
      change,
      toggleLink,
      togglePick,
      move,
      canUndo: !!history?.cursor,
      canRedo: !!history && history.cursor < history.steps.length - 1,
      reset: () => {
        if (initial) change(initial);
      },
    };
  return { plan, tryPairing, includeUnique: (target: SkillRecord, item: ItemRecord) =>
    !tryPairing(target, item) };
}

export type SandboxPlan = NonNullable<ReturnType<typeof useSandbox>['plan']>;
