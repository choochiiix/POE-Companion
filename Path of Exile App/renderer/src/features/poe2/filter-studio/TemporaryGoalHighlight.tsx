import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { temporaryGoalRule, compileRules, stageTemporaryGoal } from './model';
import { openTool } from '../tools';
import './temporary-goal.css';

export function TemporaryGoalHighlight({ base, itemLevel, goal }: { base: string; itemLevel: number; goal: string }) {
  const [notice, setNotice] = useState('');
  const rule = useMemo(() => temporaryGoalRule(base, itemLevel, goal), [base, itemLevel, goal]);
  const snippet = useMemo(() => compileRules([rule], new Set([base])), [rule, base]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setNotice('Temporary base and item-level cue copied. Paste it into a filter draft if useful.');
    } catch {
      setNotice('Clipboard access is unavailable. Select and copy the preview text manually.');
    }
  }
  return <section className="temporary-goal-highlight" aria-label="Temporary loot filter highlight">
    <h4>Temporary base highlight</h4>
    <p><strong>{rule.label}</strong> created this cue for {base} at item level {itemLevel} or higher. It highlights the supported base and level only; it does not promise particular affixes. Retire it after you fill this target.</p>
    <pre>{snippet}</pre>
    <Button size="sm" variant="outline" onClick={() => void copy()}>Copy filter cue</Button>
    <Button size="sm" variant="outline" onClick={() => { stageTemporaryGoal(rule); openTool('filters'); }}>Preview in Loot Filters</Button>
    {notice && <small role="status">{notice}</small>}
  </section>;
}
