// Read-only parser inventory. Recognition is not proof of applicability or eligibility.
import { readFileSync } from 'node:fs';
import { parsePoe2StatLine } from '../renderer/src/features/poe2/calculations-adapter.ts';

const tree = JSON.parse(readFileSync(new URL('../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const rows = Object.values(tree.nodes);
const result = { nodes: rows.length, statBearingNodes: 0, lines: 0, recognizedLines: 0,
  allLinesRecognizedNodes: 0, unresolvedLines: 0, deferredMeleeLines: 0 };
const unresolvedPatterns = new Map();
const choices = { genericAttributes: 0, variants: 0, variantEffects: 0, choiceParents: 0,
  choiceOptions: 0, masteryMarkers: 0, masteryEffectRecords: 0, classOverrideRecords: 0 };
for (const node of rows) {
  if (node.isGenericAttribute) choices.genericAttributes++;
  if (node.isMultipleChoiceVariant) {
    choices.variants++;
    choices.variantEffects += Array.isArray(node.variantEffects) ? node.variantEffects.length : 0;
  }
  if (node.type === 'choiceParent') choices.choiceParents++;
  if (node.type === 'choiceOption') choices.choiceOptions++;
  if (node.isMastery) {
    choices.masteryMarkers++;
    choices.masteryEffectRecords += Object.keys(node.masteryEffects ?? node.masteries ?? {}).length;
  }
}
for (const overrides of Object.values(tree.classNodeOverrides ?? tree.classOverrides ?? {})) {
  choices.classOverrideRecords += Object.keys(overrides).length;
}
for (const node of rows) {
  const lines = Array.isArray(node.stats) ? node.stats.filter(line => typeof line === 'string' && line.trim()) : [];
  if (!lines.length) continue;
  result.statBearingNodes++;
  let complete = true;
  for (const [index, line] of lines.entries()) {
    result.lines++;
    const plain = line.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_match, key, display) => display ?? key);
    if (/\bmelee physical damage\b/i.test(plain)) {
      result.deferredMeleeLines++;
      complete = false;
    } else if (parsePoe2StatLine(line, `${node.id}:${index}`).length) {
      result.recognizedLines++;
    } else {
      result.unresolvedLines++;
      const pattern = plain.replace(/\d+(?:\.\d+)?/g, '#');
      unresolvedPatterns.set(pattern, (unresolvedPatterns.get(pattern) ?? 0) + 1);
      complete = false;
    }
  }
  if (complete) result.allLinesRecognizedNodes++;
}
console.log(JSON.stringify({ ...result, choices,
  commonUnresolvedPatterns: [...unresolvedPatterns].sort((a, b) => b[1] - a[1]).slice(0, 25),
  limitation: 'Text recognition only; generic attribute choices, variants, applicability, class overrides, legality and external validation are not counted as supported.' }, null, 2));
