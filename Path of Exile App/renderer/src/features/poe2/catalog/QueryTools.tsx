import type { KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowUpRight } from '@/components/ui/icons';
import './query.css';

const examples = [
  ['Life rings', 'slot:ring mod:"maximum life"'],
  ['Movement boots', 'slot:boots mod:"movement speed"'],
  ['Early armour', 'slot:body-armour level<=30 str<=50'],
  ['Lightning or cold', 'mod:"lightning damage" | mod:"cold damage"'],
  ['Compare versions', 'has:variants'],
  ['Worn or shortlisted', 'is:equipped | is:shortlist'],
];

export function QueryTools({ run, clear }: { run: (query: string) => void; clear: () => void }) {
  return <section className="catalog-language" aria-label="Query reference">
    <div className="catalog-examples">
      <header><strong>Try a search</strong>
        <Button size="xs" variant="ghost" onClick={clear}>Reset filters</Button>
      </header>
      <div>{examples.map(([label, query]) => <button key={label} type="button" title={query}
        onClick={() => run(query)}>{label}<ArrowUpRight size={12}/></button>)}</div>
      <p>Examples replace the search in this catalog. Save a query in Scout filters.</p>
    </div>
    <details className="catalog-reference">
      <summary>Query syntax</summary>
      <div>
        <p><b>Match</b><code>name:</code><code>base:</code><code>slot:</code><code>class:</code><code>tag:</code><code>rarity:</code></p>
        <p><b>Require</b><code>level&lt;=30</code><code>str&gt;0</code><code>dex=0</code><code>int&lt;20</code><code>drop&gt;=15</code></p>
        <p><b>Combine</b><code>mod:"maximum life" -mod:mana</code><code>stat:fire</code><code>|</code> for OR</p>
        <p><b>Inspect</b><code>is:equipped</code><code>is:shortlist</code><code>has:art</code><code>has:variants</code><code>has:pool</code></p>
        <p>Modifier and stat conditions must match a single version. Equipment checks all weapon sets by catalog ID.</p>
      </div>
    </details>
  </section>;
}

type Move = { index: number; pin: boolean };
export function moveInGallery(event: KeyboardEvent<HTMLButtonElement>, index: number): Move | null {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.nativeEvent.isComposing) return null;
  if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    return event.repeat ? null : { index, pin: true };
  }
  const grid = event.currentTarget.closest('.poe2-item-grid');
  if (!grid || !['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return null;
  const buttons = [...grid.querySelectorAll<HTMLButtonElement>('.poe2-item-card-select')];
  if (!buttons.length) return null;
  const offset = buttons[0].getBoundingClientRect().top;
  const columnCount = buttons.findIndex(button => button.getBoundingClientRect().top > offset + 1);
  const columns = columnCount < 1 ? buttons.length : columnCount;
  event.preventDefault();
  const next = {
    Home: 0, End: buttons.length - 1, ArrowLeft: index - 1, ArrowRight: index + 1,
    ArrowUp: index - columns, ArrowDown: index + columns,
  }[event.key] ?? index;
  const target = buttons[next];
  if (!target) return null;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest' });
  return { index: next, pin: false };
}
