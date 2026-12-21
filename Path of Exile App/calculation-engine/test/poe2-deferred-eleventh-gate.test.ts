import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deferredTriggerDomains } from '../poe2/deferred-trigger-mechanics.ts';

test('specialized tree mechanics retain their affected domains', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const cases: [string, readonly string[]][] = [
    ['36891', []], ['39568', []], ['39595', []], ['39887', ['minion']],
    ['40578', ['offence']], ['41401', ['offence']], ['43250', ['resistance']],
    ['44765', ['movement']], ['44974', ['offence']], ['46444', ['duration']],
    ['46742', ['offence']], ['47759', ['offence']], ['49189', ['utility']],
    ['49874', ['offence', 'cost']], ['50042', ['utility']], ['50673', ['mitigation']],
    ['51546', ['offence']],
  ];
  for (const [id, domains] of cases) {
    assert.ok(tree.nodes[id].stats.some((line: string) =>
      JSON.stringify(deferredTriggerDomains(line.replace(/\n[ \t]*(?=[a-z])/g, ' ').split('\n')[0]!)) === JSON.stringify(domains)), id);
  }
  assert.equal(deferredTriggerDomains('Empowered Attacks Gain 16% of Damage as Extra Cold Damage while moving'), undefined);
});
