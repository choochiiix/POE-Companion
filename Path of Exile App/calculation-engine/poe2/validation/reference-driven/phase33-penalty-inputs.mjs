import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase33-progression-inputs.json', here), 'utf8'));
const fixtures = source.fixtures.filter(row => row.context.level === 37).flatMap(original =>
  [-37, -120].map(penalty => {
    const row = structuredClone(original);
    row.id = `${original.id}-penalty-${Math.abs(penalty)}`;
    row.context.resistancePenalty = penalty;
    row.companionBuild.calculation.resistancePenalty = penalty;
    const needle = '<Input name="resistancePenalty" number="0"/>';
    if (!row.referenceXml.includes(needle)) throw new Error(`${row.id} missing reference penalty`);
    row.referenceXml = row.referenceXml.replace(needle, `<Input name="resistancePenalty" number="${penalty}"/>`);
    return row;
  }));
if (fixtures.length !== 20) throw new Error('Expected 20 explicit penalty cases');
writeFileSync(new URL('phase33-penalty-inputs.json', here), `${JSON.stringify({ ...source,
  id: 'poe2-phase33-penalty-inputs', fixtures }, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} explicit penalty inputs.`);
