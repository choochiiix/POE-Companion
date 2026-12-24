import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowDownToLine, Copy, CompendiumIcon } from '@/components/ui/icons';
import { fetchJson } from '@/adapters/api';
import { equipmentItems, itemStableId } from '../character-model';
import type { SkillsSnapshot } from '../skills-types';
import type { Poe2TreeData } from '../tree-types';
import { useLab } from './lab';
import { createLevelingGuide, guideStages, levelingGuideHtml, levelingGuideMarkdown, type GuideIndex, type GuideScope } from './progression-guide';
import type { progressionPlan } from './progression';

async function loadGuideIndex(): Promise<GuideIndex> {
  const [skills, items, tree] = await Promise.allSettled([
    fetchJson<SkillsSnapshot>('/poe2/skills/data.json'),
    fetchJson<unknown>('/poe2/items/items.json'),
    fetchJson<Poe2TreeData>('/poe2/tree/tree.json'),
  ]);
  const index: GuideIndex = {};
  if (skills.status === 'fulfilled' && Array.isArray(skills.value.gems)) index.gems = new Map(skills.value.gems.map(gem => [gem.id, gem]));
  if (items.status === 'fulfilled') index.items = new Map(equipmentItems(items.value).map(item => [itemStableId(item), item]));
  if (tree.status === 'fulfilled' && tree.value?.nodes) index.tree = tree.value;
  return index;
}

function downloadGuide(name: string, contents: string) {
  const file = new Blob([contents], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'poe2'}-leveling-guide.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProgressionGuideExport({ plan, selectedIndex }: { plan: ReturnType<typeof progressionPlan>; selectedIndex: number }) {
  const lab = useLab();
  const [scope, setScope] = useState<GuideScope>('all');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [markdown, setMarkdown] = useState('');
  const name = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'PoE2 build';
  const selected = guideStages(plan, scope, selectedIndex);
  const stages = selected.length;
  async function exportGuide(format: 'html' | 'markdown') {
    if (!stages || busy) return;
    setBusy(true);
    setStatus('Resolving captured names from the local catalog…');
    setMarkdown('');
    const input = { name, notes: lab.notes, milestones: lab.milestones, scope, selectedIndex };
    try {
      const index = await loadGuideIndex();
      const guide = createLevelingGuide({ ...input, index });
      const unavailable = !index.items || !index.gems || !index.tree;
      const sourceStatus = unavailable ? ' Some catalog names were unavailable; the guide includes recorded names or IDs.' : '';
      if (format === 'html') {
        downloadGuide(name, levelingGuideHtml(guide));
        setStatus(`Downloaded HTML guide for ${guide.stages.length} ${guide.stages.length === 1 ? 'milestone' : 'milestones'}. Open the file in your browser to read or print it.${sourceStatus}`);
      } else {
        const contents = levelingGuideMarkdown(guide);
        try {
          await navigator.clipboard.writeText(contents);
          setStatus(`Copied Markdown guide for ${guide.stages.length} ${guide.stages.length === 1 ? 'milestone' : 'milestones'}.${sourceStatus}`);
        } catch {
          setMarkdown(contents);
          setStatus(`Clipboard access unavailable. Select the Markdown text below to copy.${sourceStatus}`);
        }
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not generate the guide.');
    } finally { setBusy(false); }
  }
  return <details className="progression-export">
    <summary><CompendiumIcon aria-hidden="true"/> Leveling guide export</summary>
    <div className="progression-export-body">
      <div><strong>Print or share a local guide</strong><p className="progression-muted">Includes captured loadouts, passive and gem changes, recorded campaign states, your variant and milestone notes, and checklist progress. HTML works offline and prints without the app.</p></div>
      <div className="progression-export-controls"><label>Guide scope<SpringSelect aria-label="Leveling guide scope" value={scope} disabled={busy} onChange={event => { setScope(event.target.value as GuideScope); setMarkdown(''); setStatus(''); }}>
        <option value="all">Entire roadmap</option><option value="selected" disabled={selectedIndex < 0}>Selected milestone</option><option value="through" disabled={selectedIndex < 0}>Start through selected milestone</option><option value="remaining" disabled={selectedIndex < 0}>Selected to final milestone</option>
      </SpringSelect></label><div className="progression-export-actions"><Button type="button" size="sm" disabled={busy || !stages} onClick={() => void exportGuide('html')}><ArrowDownToLine aria-hidden="true"/> Download HTML</Button><Button type="button" size="sm" variant="outline" disabled={busy || !stages} onClick={() => void exportGuide('markdown')}><Copy aria-hidden="true"/> Copy Markdown</Button></div></div>
      <p className="progression-muted">{stages} {stages === 1 ? 'milestone' : 'milestones'} in scope{selected[0] ? ` · Level ${selected[0].milestone.level}${stages > 1 ? ` → ${selected.at(-1)!.milestone.level}` : ''}` : ''}</p>
      <p className="progression-status" role="status" aria-live="polite">{status}</p>
      {markdown && <label className="progression-export-markdown">Generated Markdown<textarea readOnly rows={8} value={markdown} onFocus={event => event.currentTarget.select()}/></label>}
    </div>
  </details>;
}
