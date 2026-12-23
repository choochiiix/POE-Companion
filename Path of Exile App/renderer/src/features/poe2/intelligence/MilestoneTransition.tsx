import { useState } from 'react';
import { Comparison } from '../Comparison';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model';
import type { Build } from '../platform';
import { summarizeMilestoneTransitions } from './milestone-transition';
import type { MilestoneLevelCheck, MilestoneSnapshot } from './milestone-transition';

const describe = (value: unknown) => value === undefined ? 'not captured' : JSON.stringify(value);
function groupName(build: Build, index: number) {
  const group = Array.isArray(build.poe2Skills) ? build.poe2Skills[index] : null;
  return isRecord(group) ? String(group.name ?? group.skillId ?? 'Unknown gem') : 'Unknown gem';
}

const levelCount = (count: number) => count === 1 ? '1 level' : `${count} levels`;
function describeLevelCheck(check: MilestoneLevelCheck): string {
  if (check.status === 'unknown') return 'level comparison unavailable (target or captured level missing or invalid)';
  if (check.status === 'at') return 'captured level equals target';
  return `captured level ${levelCount(check.levels)} ${check.status} target`;
}

export function MilestoneTransition({ before, after }: { before: MilestoneSnapshot; after: MilestoneSnapshot }) {
  const [metricsOpen, setMetricsOpen] = useState(false);
  const transition = summarizeMilestoneTransitions([before, after])[0];
  const { levelPlan, tree, equipment, skills } = transition;
  const delta = levelPlan.targetDelta;
  const interval = delta === null ? 'Target interval unavailable.'
    : delta === 0 ? `Same target level (${transition.to.targetLevel}).`
    : delta > 0 ? `Target increases from level ${transition.from.targetLevel} to ${transition.to.targetLevel} (+${levelCount(delta)}).`
    : `Target decreases from level ${transition.from.targetLevel} to ${transition.to.targetLevel} (-${levelCount(-delta)}). Review the saved order.`;
  return <div className="milestone-transition">
    <p>Saved order: {transition.from.name} → {transition.to.name}. Target levels do not change captured builds.</p>
    <p>Captured class / ascendancy: {String(before.build.className ?? 'unknown')} / {String(before.build.ascendancy ?? (before.build.tree as {ascendancy?: string} | undefined)?.ascendancy ?? 'unknown')} → {String(after.build.className ?? 'unknown')} / {String(after.build.ascendancy ?? (after.build.tree as {ascendancy?: string} | undefined)?.ascendancy ?? 'unknown')}.</p>
    <h4>Level plan</h4>
    <p>{interval}</p>
    <ul>
      <li>Previous milestone: {describeLevelCheck(levelPlan.from)}.</li>
      <li>Current milestone: {describeLevelCheck(levelPlan.to)}.</li>
    </ul>
    <p>This checks captured levels only, not gear, gem or passive requirements or build legality.</p>
    <h4>Passive tree</h4>
    {!tree.comparable ? <p>{tree.reason}</p> : <>
      <p>Source-unverified: snapshots do not capture the passive-tree source or version. Node IDs are shown as recorded.</p>
      <p className="progression-diff-counts"><strong>+{tree.added.length} allocations</strong> · <strong>{tree.removed.length} removals</strong> · {tree.weaponSets.length + tree.choices.length} allocation changes</p><p>Added: {tree.added.join(', ') || 'none'} · Removed: {tree.removed.join(', ') || 'none'}</p>
      {tree.weaponSets.map(row => <p key={row.id}>Node {row.id} weapon sets: {row.before.join(', ') || 'shared'} → {row.after.join(', ') || 'shared'}</p>)}
      {tree.choices.map(row => <p key={row.kind + row.id}>Node {row.id} {row.kind}: {describe(row.before)} → {describe(row.after)}</p>)}
      {tree.limitations.filter(text => !text.includes('source-unverified')).map(text => <p key={text}>{text}</p>)}
    </>}
    <h4>Equipment</h4>
    {equipment.changes.length ? <div className="progression-diff-rows">{equipment.changes.map((row, index) => {
      const previous = getEquippedItem(before.build, row.slot, row.weaponSet ?? 1);
      const current = getEquippedItem(after.build, row.slot, row.weaponSet ?? 1);
      const label = EQUIPMENT_SLOTS.find(slot => slot.key === row.slot)?.label ?? row.slot;
      return <div className="progression-diff-row" key={index}><strong>{label}{row.weaponSet ? ` · Weapon set ${row.weaponSet}` : ''}</strong><span className="progression-diff-kind">{row.kind === 'modified' ? 'Item details changed' : row.kind}</span><span>{String(previous?.name ?? row.beforeId ?? 'Empty')} → {String(current?.name ?? row.afterId ?? 'Empty')}</span>{row.changedFields.length > 0 && <details><summary>Changed fields · {row.changedFields.length}</summary>{row.changedFields.map(field => <p key={field}>{field}: {describe(previous?.[field])} → {describe(current?.[field])}</p>)}</details>}<small>{row.slot}{row.weaponSet ? ` (weapon set ${row.weaponSet})` : ' (shared)'}: {row.kind}</small></div>;
    })}</div> : <p>No captured equipment changes detected.</p>}
    {equipment.limitations.map(text => <p key={text}>{text}</p>)}
    <h4>Gems and supports</h4>
    {!skills.comparable ? <p>{skills.reason}</p> : <>
      {skills.changed.length ? <ul>{skills.changed.map((row, index) => <li key={index}><strong>{groupName(before.build, row.beforeIndex)} → {groupName(after.build, row.afterIndex)}</strong> · Set {row.set}: {row.changes.map(change => `${change.field}: ${describe(change.before)} → ${describe(change.after)}`).join('; ')}</li>)}</ul> : <p>No matched group changes detected.</p>}
      {skills.unmatchedBefore.map(row => <p key={`before-${row.index}`}>Unmatched previous group: set {row.set}, {groupName(before.build, row.index)} (row {row.index + 1}).</p>)}
      {skills.unmatchedAfter.map(row => <p key={`after-${row.index}`}>Unmatched current group: set {row.set}, {groupName(after.build, row.index)} (row {row.index + 1}).</p>)}
      {skills.limitations.map(text => <p key={text}>{text}</p>)}
    </>}
    {!transition.numeric.comparable ? <p role="status">Numeric comparison unavailable: {transition.numeric.reason}</p> : <details onToggle={event => setMetricsOpen(event.currentTarget.open)}><summary>Compare modeled metrics</summary>{metricsOpen && <><p>{transition.numeric.reason}</p><Comparison before={before.build} after={after.build}/></>}</details>}
  </div>;
}
