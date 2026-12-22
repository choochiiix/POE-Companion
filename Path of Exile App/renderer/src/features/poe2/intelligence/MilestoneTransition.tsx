import { useState } from 'react';
import { Comparison } from '../Comparison';
import { summarizeMilestoneTransitions } from './milestone-transition';
import type { MilestoneSnapshot } from './milestone-transition';

const describe = (value: unknown) => value === undefined ? 'not captured' : JSON.stringify(value);

export function MilestoneTransition({ before, after }: { before: MilestoneSnapshot; after: MilestoneSnapshot }) {
  const [metricsOpen, setMetricsOpen] = useState(false);
  const transition = summarizeMilestoneTransitions([before, after])[0];
  const { tree, equipment, skills } = transition;
  return <div style={{ overflowWrap: 'anywhere' }}>
    <p>Saved order: {transition.from.name} → {transition.to.name}. Target levels do not change captured builds.</p>
    <p>Captured class / ascendancy: {String(before.build.className ?? 'unknown')} / {String(before.build.ascendancy ?? (before.build.tree as {ascendancy?: string} | undefined)?.ascendancy ?? 'unknown')} → {String(after.build.className ?? 'unknown')} / {String(after.build.ascendancy ?? (after.build.tree as {ascendancy?: string} | undefined)?.ascendancy ?? 'unknown')}.</p>
    <h4>Passive tree</h4>
    {!tree.comparable ? <p>{tree.reason}</p> : <>
      <p>Source-unverified: snapshots do not capture the passive-tree source or version. Node IDs are shown as recorded.</p>
      <p>Added: {tree.added.join(', ') || 'none'} · Removed: {tree.removed.join(', ') || 'none'}</p>
      {tree.weaponSets.map(row => <p key={row.id}>Node {row.id} weapon sets: {row.before.join(', ') || 'shared'} → {row.after.join(', ') || 'shared'}</p>)}
      {tree.choices.map(row => <p key={row.kind + row.id}>Node {row.id} {row.kind}: {describe(row.before)} → {describe(row.after)}</p>)}
      {tree.limitations.filter(text => !text.includes('source-unverified')).map(text => <p key={text}>{text}</p>)}
    </>}
    <h4>Equipment</h4>
    {equipment.changes.length ? <ul>{equipment.changes.map((row, index) => <li key={index}>{row.slot}{row.weaponSet ? ` (weapon set ${row.weaponSet})` : ' (shared)'}: {row.kind === 'modified' ? 'same-base slot details changed' : row.kind} {row.beforeId ?? 'empty'} → {row.afterId ?? 'empty'}{row.changedFields.length ? `; fields: ${row.changedFields.join(', ')}` : ''}</li>)}</ul> : <p>No captured equipment changes detected.</p>}
    {equipment.limitations.map(text => <p key={text}>{text}</p>)}
    <h4>Gems and supports</h4>
    {!skills.comparable ? <p>{skills.reason}</p> : <>
      {skills.changed.length ? <ul>{skills.changed.map((row, index) => <li key={index}>Set {row.set}, group {row.groupId ?? `legacy row ${row.beforeIndex + 1}`} ({row.matchedBy}): {row.changes.map(change => `${change.field}: ${describe(change.before)} → ${describe(change.after)}`).join('; ')}</li>)}</ul> : <p>No matched group changes detected.</p>}
      {skills.unmatchedBefore.map(row => <p key={`before-${row.index}`}>Unmatched previous group: set {row.set}, {row.skillId ?? 'unknown skill'} (row {row.index + 1}).</p>)}
      {skills.unmatchedAfter.map(row => <p key={`after-${row.index}`}>Unmatched current group: set {row.set}, {row.skillId ?? 'unknown skill'} (row {row.index + 1}).</p>)}
      {skills.limitations.map(text => <p key={text}>{text}</p>)}
    </>}
    {!transition.numeric.comparable ? <p role="status">Numeric comparison unavailable: {transition.numeric.reason}</p> : <details onToggle={event => setMetricsOpen(event.currentTarget.open)}><summary>Compare modeled metrics</summary>{metricsOpen && <><p>{transition.numeric.reason}</p><Comparison before={before.build} after={after.build}/></>}</details>}
  </div>;
}
