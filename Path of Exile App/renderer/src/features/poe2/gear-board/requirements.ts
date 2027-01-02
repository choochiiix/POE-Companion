import type { Poe2RequirementResult } from '../../../../../calculation-engine/poe2/model.ts';
import { campaignActs, campaignRewards } from '../campaign/campaign-planner.ts';

export function requirementSummary(check: Poe2RequirementResult): string | undefined {
  if (check.status === 'met') return;
  if (check.status === 'invalid') return 'Item is not eligible for this slot.';
  const deficits = Object.entries(check.deficits).map(([stat, value]) =>
    stat[0].toUpperCase() + stat.slice(1) + ' short by ' + value + '.');
  return deficits.length ? deficits.join(' ') : 'Requirements could not be verified.';
}

/** Keep engine evidence intact. Only translate known reward choices for the equipment UI. */
export function requirementMessages(check: Poe2RequirementResult): string[] {
  if (check.status === 'met') return [];
  const messages = check.reasons.map(reason => {
    if (!reason.startsWith('Campaign reward state could change effective ')) return reason;
    const choice = campaignRewards.find(row => row.kind === 'choice' && reason.endsWith(': ' + row.attribute + '.'));
    if (choice?.kind !== 'choice') return reason;
    const act = campaignActs.find(entry => entry.id === choice.act)?.title;
    const attribute = choice.attribute.split('.').at(-1)!;
    return 'Confirm ' + choice.title + (act ? ' (' + act + ')' : '') +
      ' in Campaign rewards to check ' + attribute[0].toUpperCase() + attribute.slice(1) + '.';
  });
  for (const [stat, value] of Object.entries(check.deficits)) {
    messages.push(stat[0].toUpperCase() + stat.slice(1) + ' short by ' + value + '.');
  }
  return messages.length ? messages : ['Requirements ' + check.status + '.'];
}
