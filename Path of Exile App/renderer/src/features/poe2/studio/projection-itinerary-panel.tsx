import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowDownToLine, Copy, ListChecks } from '@/components/ui/icons';
import type { Poe2ItemRequirementInput } from '../../../../../calculation-engine/poe2/model';
import type { projectionRequirements } from './projection-model';
import { buildItinerary, itineraryHtml, itineraryMarkdown, type ItineraryDocument } from './projection-itinerary';

export function ProjectionItinerary({ requirements, name, level, activeName, targetName, gear, skills, weaponSet, jump }: {
  requirements: ReturnType<typeof projectionRequirements>; name: (input: Poe2ItemRequirementInput) => string;
  level: number; activeName: string; targetName: string; gear: boolean; skills: boolean; weaponSet: number; jump: (level: number) => void;
}) {
  const [blockersOnly, setBlockersOnly] = useState(true);
  const [reviewed, setReviewed] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [fallback, setFallback] = useState('');
  const itinerary = buildItinerary(requirements, level, blockersOnly, reviewed, name);
  const doc: ItineraryDocument = { activeName, targetName, level, gear, skills, weaponSet, blockersOnly, groups: itinerary.groups };
  const toggle = (key: string, checked: boolean) => setReviewed(previous => checked ? [...new Set([...previous, key])] : previous.filter(value => value !== key));
  const download = () => {
    const url = URL.createObjectURL(new Blob([itineraryHtml(doc)], { type: 'text/html;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${activeName.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 60) || 'poe2'}-level-${level}-itinerary.html`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Itinerary downloaded. Open the HTML file to print it.');
  };
  const copy = async () => {
    const contents = itineraryMarkdown(doc);
    setFallback('');
    try { await navigator.clipboard.writeText(contents); setStatus('Leveling checklist copied to clipboard.'); }
    catch { setFallback(contents); setStatus('Clipboard unavailable. Select the Markdown below to copy.'); }
  };
  return <section className="projection-itinerary" aria-label="Leveling itinerary">
    <header><div><span className="projection-kicker"><ListChecks aria-hidden="true"/> Leveling itinerary</span><h3>Play your next steps</h3><p className="projection-muted">Current projection level {level} · {targetName}</p></div><div className="projection-itinerary-progress"><strong>{itinerary.completed}/{itinerary.entries.length} reviewed</strong><progress aria-label="Itinerary review completion" value={itinerary.completed} max={Math.max(1,itinerary.entries.length)}/><small>{itinerary.blockers} blockers · {itinerary.gaps} source gaps</small></div></header>
    <div className="projection-itinerary-tools"><div role="group" aria-label="Itinerary filter"><Button size="xs" type="button" variant={blockersOnly ? 'default' : 'outline'} aria-pressed={blockersOnly} onClick={() => { setBlockersOnly(true); setFallback(''); }}>Blockers only</Button><Button size="xs" type="button" variant={!blockersOnly ? 'default' : 'outline'} aria-pressed={!blockersOnly} onClick={() => { setBlockersOnly(false); setFallback(''); }}>All requirements</Button></div>{itinerary.nextLevel !== null && <Button size="sm" type="button" onClick={() => jump(itinerary.nextLevel!)}>Advance to next unlock · Lv {itinerary.nextLevel}</Button>}</div>
    <p className="projection-muted">Check steps after reviewing them in game. Canonical statuses remain independent of this session checklist. Future rows show requirements to prepare, while current-level blockers and source gaps need review.</p>
    <div className="projection-itinerary-list">{itinerary.groups.length ? itinerary.groups.map(group => <details key={group.id} open={group.id === 'now' || group.level === itinerary.nextLevel || group.id === 'unknown'}><summary><span>{group.title}</span><small>{group.entries.length} {group.entries.length === 1 ? 'step' : 'steps'} · {group.entries.filter(row => row.reviewed).length} reviewed</small></summary>{group.level !== null && group.level <= 100 && <Button size="xs" variant="outline" type="button" onClick={() => jump(group.level!)}>Preview at level {group.level}</Button>}{group.level !== null && group.level > 100 && <p className="projection-alert">Threshold exceeds the supported projection range.</p>}{group.entries.map((entry,i) => <label key={`${entry.key}:${i}`} className="projection-itinerary-check"><input type="checkbox" checked={entry.reviewed} onChange={event => toggle(entry.key, event.target.checked)}/><span><strong>{entry.title}{entry.sourceGap && <em>Source gap</em>}</strong><small>{entry.details}</small></span></label>)}</details>) : <p className="projection-muted">No {blockersOnly ? 'blockers or unresolved requirements' : 'captured requirements'} in this projection.</p>}</div>
    <div className="projection-itinerary-tools"><p className="projection-muted">Export the visible checklist and its current review states.</p><div><Button type="button" size="sm" variant="outline" onClick={download}><ArrowDownToLine aria-hidden="true"/> Printable HTML</Button><Button type="button" size="sm" variant="outline" onClick={() => void copy()}><Copy aria-hidden="true"/> Copy checklist</Button></div></div>
    {status && <p role="status" className="projection-gain">{status}</p>}
    {fallback && <label className="projection-itinerary-copy">Generated Markdown<textarea readOnly rows={6} value={fallback} onFocus={event => event.currentTarget.select()}/></label>}
  </section>;
}
