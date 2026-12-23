import { readFileSync } from 'node:fs';
import { emitWorkshopFile } from './poe2-workshop-output.mjs';

const treePath = 'data-sources/poe2/tree/source-1.0.0/data.json';
const outPath = 'crafting-engine/poe2/distillation-recipes.generated.json';
const tsPath = 'crafting-engine/poe2/distillation-recipes.generated.ts';
const tree = JSON.parse(readFileSync(treePath, 'utf8'));
const recipes = Object.values(tree.nodes)
  .filter(node => (node.isNotable || node.id === 'DeliriumAnoint_ZarokhsGift_') && Array.isArray(node.recipe) && node.recipe.length === 3)
  .map(node => ({ id: String(node.id), name: String(node.name), emotions: node.recipe.map(String) }))
  .sort((a, b) => a.id.localeCompare(b.id));
if (recipes.length !== 959) throw new Error(`Expected 959 pinned notable and Zarokh recipes, found ${recipes.length}.`);
emitWorkshopFile(outPath, `${JSON.stringify({ source: treePath, recipes }, null, 2)}\n`);
emitWorkshopFile(tsPath, `// Generated from ${treePath} by scripts/poe2-workshop-distillation.mjs.\nexport const INSTILL_RECIPES = ${JSON.stringify(recipes)} as const;\n`);
console.log(`Verified ${recipes.length} recipes to ${outPath} and ${tsPath}`);
