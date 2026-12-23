import { useLayoutEffect, useState } from 'react';
import type { Build } from '../platform';
import type { SkillRecord } from '../theory-data';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import { prepareSkill } from '../advisor/setup';

export type Step = { label: string; build: Build };
type Pin = Step & { id: string };
type Session = {
  base: Build; steps: Step[]; cursor: number; pins: Pin[]; reference: string; name: string;
  tab: 'Advisor' | 'Curve' | 'Links' | 'Passives' | 'Uniques' | 'Isolate';
};

// Drafts live in this window, outside the saved build. Keep recent edited sessions only.
const sessions = new Map<string, Session>();
const limit = 12;
function start(base: Build, skill: SkillRecord): Step {
  const set = base.weaponSet === 2 || base.weaponSet === 3 ? base.weaponSet : 1;
  const next = prepareSkill((base.poe2Skills ?? []) as SkillGroupSave[], skill, set);
  return { label: 'Starting setup', build: next ? { ...base, poe2Skills: next } : base };
}

export function useTrialSession(id: string, source: Build, skill: SkillRecord) {
  const key = JSON.stringify([id, source.weaponSet ?? 1, skill.id]);
  const [session, set] = useState<Session>(() => sessions.get(key) ?? {
    base: source, steps: [start(source, skill)], cursor: 0, pins: [], reference: '', name: '', tab: 'Advisor',
  });
  useLayoutEffect(() => {
    sessions.delete(key);
    if (session.steps.length > 1 || session.pins.length || session.name) sessions.set(key, session);
    if (sessions.size > limit) sessions.delete(sessions.keys().next().value!);
  }, [key, session]);
  const update = (changes: Partial<Session>) => set(previous => ({ ...previous, ...changes }));
  const draft = session.steps[session.cursor];
  const baseline = session.pins.find(row => row.id === session.reference) ?? session.steps[0];
  function append(step: Step) {
    set(previous => {
      if (JSON.stringify(step.build) === JSON.stringify(previous.steps[previous.cursor].build)) return previous;
      const steps = [...previous.steps.slice(0, previous.cursor + 1), step];
      if (steps.length > 30) steps.splice(1, 1);
      return { ...previous, steps, cursor: steps.length - 1 };
    });
  }
  function pin() {
    if (session.pins.length >= 4) return;
    const id = crypto.randomUUID();
    const label = session.name.trim() || 'Setup ' + (session.pins.length + 1) + ' · ' + draft.label;
    update({ pins: [...session.pins, { id, label, build: draft.build }], reference: id, name: '' });
  }
  function remove(id: string) {
    update({ pins: session.pins.filter(row => row.id !== id), reference: session.reference === id ? '' : session.reference });
  }
  function reset() {
    update({ base: source, steps: [start(source, skill)], reference: '', cursor: 0, name: '' });
  }
  return { ...session, draft: draft.build, baseline, update, reset, append, pin, remove };
}
