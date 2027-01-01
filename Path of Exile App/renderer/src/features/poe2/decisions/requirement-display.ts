import type { Poe2ItemRequirementInput } from '../../../../../calculation-engine/poe2/index.ts';
import type { Poe2ItemRecord } from '../character-model.ts';
import type { evaluateBuild } from '../evaluation.ts';

type Evaluation = ReturnType<typeof evaluateBuild>;
export type DisplayRequirements = Partial<Record<'level' | 'strength' | 'dexterity' | 'intelligence', number>>;
export type ComparisonRequirements = {
  before?: DisplayRequirements;
  after?: DisplayRequirements;
  warning?: string;
  blocked: boolean;
};

// The adapter has applied local attribute changes. Global modifiers still belong to the engine.
function display(row: Poe2ItemRequirementInput | undefined, item: Poe2ItemRecord | null) {
  if (!row?.requirementsKnown) return;
  const printed = item?.requirements?.level;
  const level = typeof printed === 'number' && Number.isSafeInteger(printed)
    ? Math.max(printed, row.requiredLevel ?? 0) : row.requiredLevel;
  return { ...row.requiredAttributes, level };
}

export function comparisonRequirements(
  before: Evaluation, after: Evaluation, source: string, buildLevel: number,
  beforeItem: Poe2ItemRecord | null, afterItem: Poe2ItemRecord,
): ComparisonRequirements {
  const current = before.input.equipment?.find(row => row.sourceId === source);
  const incoming = after.input.equipment?.find(row => row.sourceId === source);
  const checked = incoming?.requiredLevel;
  const printed = afterItem.requirements?.level;
  const stricter = typeof printed === 'number' && Number.isSafeInteger(printed) &&
    checked !== undefined && printed > checked;
  return {
    before: display(current, beforeItem),
    after: display(incoming, afterItem),
    ...(stricter && { warning: `Item requires level ${printed}. The comparison checked level ${checked}.` }),
    blocked: stricter && buildLevel < printed,
  };
}
