import type { Poe2Modifier } from './model.ts';

export function mapHighestGemRequirementAttribute(text: string, id: string): Poe2Modifier | undefined {
  const plain = text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key).trim().replace(/[.,;]+$/, '');
  // The pinned tree spells "satisfied" with a single t.
  return /^Attribute Requirements of Gems can be satisi?fied by your highest Attribute$/i.test(plain)
    ? { id, stat: 'gemRequirementsUseHighestAttribute', kind: 'BASE', value: 1, scope: 'global' } : undefined;
}
