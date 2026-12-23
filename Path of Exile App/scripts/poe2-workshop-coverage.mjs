import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { artOutsideMilestone } from './poe2-workshop-art-scope.mjs';
import { currencies, witnesses, catalog } from './poe2-workshop-witnesses.mjs';
import { currencyEvidence } from '../crafting-engine/poe2/support.ts';
import { currencyNames, currencyCategories, WORKSHOP_RULES } from '../crafting-engine/poe2/identities.ts';
import { omenTargets, actionKey } from '../crafting-engine/poe2/workshop.ts';

const read = name => JSON.parse(readFileSync(name, 'utf8'));
const baseline = read('crafting-engine/test/fixtures-poe2-workshop-003d160d.json');
const inventory = read('docs/POE2-WORKSHOP-INVENTORY.json');
const records = inventory.entries.filter(row => row.disposition === 'catalogued');
const all = new Set(currencies.map(c=>c.id));
assert.equal(all.size,currencies.length);
assert.deepEqual(new Set(currencyNames.keys()),all);
assert.deepEqual(new Set(records.map(r=>r.id)),all);
assert.ok(inventory.rawIdentityCount === inventory.entries.length);
assert.ok(baseline.currencies.every(id=>all.has(id)) && baseline.currencies.length===188);
assert.ok(baseline.referenceOnly.every(id=>baseline.currencies.includes(id)) && baseline.referenceOnly.length===81);
const checksums = Object.fromEntries([
  'renderer/public/poe2/currency/catalog.json', 'renderer/public/poe2/items/items.json',
  'renderer/public/poe2/crafting/targets.json', 'renderer/public/poe2/augments/index.json',
  'crafting-engine/poe2/essence-runtime-audit.json', 'docs/POE2-WORKSHOP-INVENTORY.json',
].map(name=>[name,createHash('sha256').update(readFileSync(name)).digest('hex')]));
const counts = rows=>({
  total:rows.length,
  executable:rows.filter(r=>r.witnesses.length).length,
  verified:rows.filter(r=>r.status==='verified').length,
  simulated:rows.filter(r=>r.status==='simulated').length,
  partial:rows.filter(r=>r.status==='partial').length,
  unavailable:rows.filter(r=>r.status==='unavailable').length,
  historical:rows.filter(r=>r.status==='historical').length,
  missingArt:rows.filter(r=>!r.icon).length,
  paidTargetExamples:rows.reduce((n,r)=>n+r.witnesses.length,0),
});
const rows = currencies.map(c=>{
  const evidence=currencyEvidence(c.id);
  assert.equal(currencyNames.get(c.id),c.name);
  assert.equal(currencyCategories.get(c.id),c.category);
  assert.ok(evidence,c.id);
  assert.equal(c.source.recordId,c.id);
  const source=records.find(r=>r.id===c.id);
  assert.equal(source.name,c.name);
  assert.equal(source.icon,c.icon);
  const {witnesses:paid,rejection}=witnesses(c);
  const expected=!['unavailable','historical'].includes(evidence.status);
  assert.equal(!!paid.length,expected,'Unexpected runtime support for '+c.id);
  assert.ok(rejection?.reason && rejection.code,'Missing rejection evidence for '+c.id);
  const original=baseline.referenceOnly.includes(c.id)?'reference':
    baseline.currencies.includes(c.id)?'action':'added';
  return {id:c.id,name:c.name,category:c.category,original,icon:c.icon,
    ...(c.artReason && {artReason:c.artReason}),
    ...evidence,action:omenTargets.get(c.name) ?? actionKey(c.id),
    sourceTargets:c.targetFamilies,sourceDescription:c.description,
    rejection,witnesses:paid};
});
const group = key=>Object.fromEntries(Object.entries(Object.groupBy(rows,c=>c[key]))
  .map(([name,records])=>[name,counts(records)]));
const targets = [...new Set(rows.flatMap(row=>row.witnesses.map(w=>w.target)))].sort();
const byTarget = Object.fromEntries(targets.map(name=>[name,counts(rows.filter(r=>
  r.witnesses.some(w=>w.target===name)).map(r=>({...r,witnesses:r.witnesses.filter(w=>w.target===name)})))]));
const coverage = {
  schema:1,patch:catalog.patch,rules:WORKSHOP_RULES,pin:inventory.patch,checksums,
  originalRevision:baseline.revision,namespace:inventory.totals,
  policies:{
    verified:'Deterministic supported change with no sampled outcome. This classification does not imply complete game parity.',
    simulated:'A supported operation with stated sampling assumptions. Binary spawn flags establish eligibility only.',
    partial:'A paid change was verified. At least one target, range, rule, or outcome remains unresolved.',
    unavailable:'A catalogued identity with insufficient evidence for an executable operation.',
    historical:'Retained identity explicitly removed by GGG. Excluded from the current action count.',
    examples:'One paid representative per witnessed target group. Different Jewel colours and Time-Lost variants are separate. Missing pairs are not a proof of illegality. See the base, Essence, Runeforge, Well and socket matrices for broader sweeps.',
    sourceTargets:'Inventory search terms only. The runtime checks each exact class, source and staged item.',
    negative:'Rejected session operations must preserve the item, history, RNG, spend and armed Omens.',
    seed:'Each input starts at the reported level and seed. Setup lists the actual preceding actions. Unique recipes follow linked predecessor steps. Only explicitly chosen Well modifiers are committed.',
    art:'Local path presence is counted separately from verification. Run the built art audit for identity, binary, pixel and decode checks.',
  },
  total:counts(rows),baseline:group('original'),byCategory:group('category'),byTarget,rows,
};
const json='docs/POE2-WORKSHOP-COVERAGE.json';
const md='docs/POE2-WORKSHOP-COVERAGE.md';
const missing=rows.filter(c=>!c.witnesses.length);
const table = entries=>[
  '| Group | IDs | Paid | Verified | Simulated | Partial | Blocked | Historical |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(entries).map(([name,r])=>[name,r.total,r.executable,r.verified,r.simulated,r.partial,
    r.unavailable,r.historical].join(' | ')).map(row=>'| '+row+' |'),
].join('\n');
const lines=[
  '# Workshop currency coverage','',
  'Reproduce with `node scripts/poe2-workshop-coverage.mjs` and compare with `--check`.',
  'The [JSON registry](POE2-WORKSHOP-COVERAGE.json) records raw identities, rules, limitations, target examples, selections, observed changes and rejection reasons. Its inputs include the [namespace inventory](POE2-WORKSHOP-INVENTORY.md).','',
  '## Counts by category','',
  table({...coverage.byCategory,Total:coverage.total}),'',
  'Paid includes verified, simulated and partial identities. A paid step must change state or produce an output. The audit checks actual effects, costs, validation and undo/redo, including resolution of intermediate steps. Its '+coverage.total.paidTargetExamples.toLocaleString('en-US')+' examples are deterministic regression cases. They supply no live drop or crafting odds.','',
  '## Change since '+baseline.revision,'',table(coverage.baseline),'',
  '## Catalogued items with no executable operation','',
  ...missing.map(c=>'- **'+c.name+'** (`'+c.id+'`) — '+c.limitation),'',
  '## Interpretation','',
  ...Object.entries(coverage.policies).slice(0,5).map(([key,v])=>'- **'+key+'** — '+v),'',
  'Each partial entry carries its exact limitation in the registry. Consult [Runeforging](POE2-WORKSHOP-RUNEFORGING.json), [Essences](../crafting-engine/poe2/essence-runtime-audit.json), [ordinary eligibility](POE2-WORKSHOP-POOLS.json), [the Well](POE2-WORKSHOP-WELL-AUDIT.json), [socket coverage](POE2-WORKSHOP-SOCKETS.md) and [artwork](POE2-WORKSHOP-ART.md) for the separate denominators.','',
  '## Paid examples by target','',
  coverage.policies.examples,'',
  'Each row counts distinct identities with a paid example on this target. A currency may be present on more than one row. The status columns describe the whole identity across all targets.','',
  table(byTarget),'',
];
for(const [file,body] of [[json,JSON.stringify(coverage,null,2)+'\n'],[md,lines.join('\n')]]) {
  if(process.argv.includes('--check')){
    if(readFileSync(file,'utf8').replaceAll('\r\n','\n')!==body) throw Error(file+' has drifted. Re-run the coverage generator.');
  } else writeFileSync(file,body);
}
console.log(JSON.stringify({currencyCoverage:coverage.total,baseline:coverage.baseline,missing:missing.map(r=>r.name)}));
if(process.argv.includes('--strict') && (coverage.total.partial || coverage.total.unavailable ||
    rows.some(row => !row.icon && !artOutsideMilestone({...row, status: 'missing'}))))
  process.exitCode=1;
