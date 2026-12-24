import { type Entry, compareColumns, gearChanges, itemLabel, skillChanges, treeChanges } from './comparison-board-model.ts';
import { exactAffixes, exactGemChanges, exactRequirements, describeValue } from './comparison-board-detail.ts';

type Comparison = ReturnType<typeof compareColumns>;
const md = (value: unknown) => String(value ?? 'Unavailable').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|');
const value = (amount: number | null, suffix = '') => amount === null ? 'Unavailable' : amount.toLocaleString('en-US', { maximumFractionDigits: 4 }) + suffix;
const field = (label: string, before: unknown, after: unknown) =>
  '- ' + md(label) + ': ' + md(describeValue(before)) + ' → ' + md(describeValue(after));

export function comparisonMarkdown(entries: readonly Entry[], comparison: Comparison | undefined,
  context: { penalty: number; enemy: number; patch?: string; accuracy?: number; evasion?: number; distanceMeters?: number },
  changesOnly: boolean, metricsChangedOnly = false) {
  const baseline = entries[0];
  if (!baseline) return '';
  const output = ['# POE Companion build comparison', '', 'Baseline: ' + md(baseline.name), '',
    'Pinned snapshot: ' + md(context.patch ?? 'Unavailable'), '',
    'Campaign penalty: ' + context.penalty + '% · Enemy resistance: ' + context.enemy + '%' +
      ' · Enemy accuracy: ' + md(context.accuracy) + ' · Target evasion: ' + md(context.evasion) + ' · Distance: ' + md(context.distanceMeters), '',
    'Independent calculation engine with partial mechanical coverage. Verified changes require each metric and comparison context to satisfy the calculation eligibility gate. Provisional values are incomplete modeled subtotals; no deltas are reported for them. Direct saved-input differences do not establish a mechanical gain.', '',
    '## Builds', ''];
  entries.forEach((entry, index) => {
    const evaluation = comparison?.columns[index]?.evaluation;
    output.push('- **' + md(entry.name) + '** · ' + md(entry.build.className) + ' · level ' + md(entry.build.level) +
      ' · weapon set ' + md(evaluation?.input.weaponSet ?? entry.build.weaponSet) +
      (evaluation ? ' · ' + evaluation.result.diagnostics.length + ' unresolved effects' : ' · Calculation unavailable'));
  });
  output.push('', '## Modeled metrics', '');
  if (!comparison) output.push('Calculation unavailable. Direct input changes follow.', '');
  else {
    const rows = comparison.rows.filter(row => !metricsChangedOnly || row.cells.some(cell => cell.difference?.delta));
    output.push('| Metric | ' + entries.map(entry => md(entry.name)).join(' | ') + ' |',
      '| --- | ' + entries.map(() => '---').join(' | ') + ' |');
    rows.forEach(({ metric, cells }) => {
      output.push('| ' + md(metric.name) + ' | ' + cells.map((cell, index) => {
        const suffix = metric.percent ? '%' : metric.suffix ?? '';
        const status = cell.value === null ? '' : cell.verified ? ' (verified)' : ' (provisional)';
        const difference = index ? cell.difference ? '; Δ ' + (cell.difference.delta > 0 ? '+' : '') +
          value(cell.difference.delta, metric.percent ? ' pp' : suffix) : '; Δ blocked' : '';
        return md(value(cell.value, suffix) + status + difference);
      }).join(' | ') + ' |');
    });
    if (!rows.length) output.push('', 'No verified metric differences in this selection.');
    output.push('', '### Blocked comparison reasons');
    comparison.rows.forEach(({ metric, cells }) => cells.forEach((cell, index) => {
      if (index && !cell.difference) output.push('- ' + md(entries[index].name) + ' / ' + md(metric.name) +
        ': ' + md(cell.reasons.join(' ') || 'Comparison unavailable.'));
    }));
  }
  entries.slice(1).forEach((entry, index) => {
    output.push('', '## Direct changes — ' + md(entry.name), '', '### Gear', '');
    const gear = gearChanges(baseline.build, entry.build);
    if (!gear.length) output.push('No active gear differences.');
    gear.forEach(change => {
      output.push('', '#### ' + md(change.slot) + ': ' + md(itemLabel(change.before)) + ' → ' + md(itemLabel(change.after)), '');
      exactAffixes(change.before, change.after, changesOnly).forEach(row => {
        output.push('- ' + row.status + ' (' + md(row.affix.field) + '): ' + md(row.affix.text) + ' · saved source: ' + md(describeValue(row.affix.source)));
      });
      const requirements = exactRequirements(change.before, change.after, comparison?.columns[0]?.evaluation,
        comparison?.columns[index + 1]?.evaluation, change.slotKey, changesOnly);
      requirements.saved.forEach(change => output.push(field('Saved requirement ' + change.label, change.before, change.after)));
      requirements.modeled.forEach(change => output.push(field('Engine requirement ' + change.label, change.before, change.after)));
    });
    output.push('', '### Skills', '');
    const skills = skillChanges(baseline.build, entry.build);
    if (!skills.length) output.push('No skill group differences.');
    skills.forEach(change => {
      output.push('#### ' + md(change.id));
      const details = exactGemChanges(change.before, change.after, changesOnly);
      details.fields.forEach(change => output.push(field(change.label, change.before, change.after)));
      details.links.forEach(link => {
        output.push('- Support ' + md(link.id) + ' (' + link.status.toLowerCase() + ')');
        link.fields.forEach(change => output.push('  ' + field(change.label, change.before, change.after)));
      });
    });
    const tree = treeChanges(baseline.build, entry.build);
    output.push('', '### Passive tree', '', '- Added nodes: ' + (tree.added.map(md).join(', ') || 'None'),
      '- Removed nodes: ' + (tree.removed.map(md).join(', ') || 'None'));
    tree.changed.forEach(change => output.push(field(change.id + ' · ' + change.field, change.before, change.after)));
  });
  return output.join('\n') + '\n';
}
