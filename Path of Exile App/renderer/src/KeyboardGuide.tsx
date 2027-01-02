import { useEffect, useState } from 'react';
import type { Route } from './App';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Columns2, CompendiumIcon, ItemLibraryIcon, Keyboard, MarketIcon, NotebookPen,
  SearchIcon, SkillTreeIcon, Workflow,
} from '@/components/ui/icons';
import './styles/keyboard-guide.css';

type Group = {
  id: Route | 'split' | 'workspace';
  title: string;
  icon: typeof Keyboard;
  rows: [string, string][];
};

const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl';
const workspace: Group = {
  id: 'workspace', title: 'Workspace', icon: Keyboard, rows: [
    ['Search builds, tools and gear', mod + ' K'],
    ['Capture a quick note', 'Ctrl Shift J'],
    ['Move through the sidebar', 'Arrows'],
    ['Open this guide', '?'],
  ],
};
const groups: Group[] = [
  { id: 'split', title: 'Split view on desktop', icon: Columns2, rows: [
    ['Pin or unpin a sidebar section', 'Shift Click'],
    ['Resize with the divider focused', 'Left/Right'],
    ['Reset the divider to the middle', 'Enter'],
  ] },
  { id: 'tree', title: 'Skill tree', icon: SkillTreeIcon, rows: [
    ['Search nodes on the tree', '/'],
    ['Go to a search match', 'Enter'],
    ['Zoom the tree in or out', '+/-'],
  ] },
  { id: 'items', title: 'Item library', icon: ItemLibraryIcon, rows: [
    ['Inspect adjacent items', 'Arrows'],
    ['Open actions for a focused item', 'Enter'],
    ['Toggle the item on your shortlist', 'S'],
  ] },
  { id: 'notes', title: 'Notes', icon: NotebookPen, rows: [
    ['Bold in Source mode', mod + ' B'],
    ['Italics in Source mode', mod + ' I'],
    ['Save a quick capture', mod + ' Enter'],
  ] },
  { id: 'canvas', title: 'Canvas', icon: Workflow, rows: [
    ['Fit the board', '0'],
    ['Select all cards', mod + ' A'],
    ['Move selected cards or pan', 'Arrows'],
    ['Undo a board edit', mod + ' Z'],
    ['Redo a board edit', mod + ' Shift Z'],
  ] },
  { id: 'compendium', title: 'Compendium', icon: CompendiumIcon, rows: [
    ['Search the dictionary', '/'],
    ['Move through search results', 'Up/Down'],
    ['Read the selected entry', 'Enter'],
  ] },
  { id: 'market', title: 'Market', icon: MarketIcon, rows: [
    ['Search the market', '/'],
    ['Clear the focused search', 'Esc'],
  ] },
];

type Props = { route: Route; split: Route | null; open: boolean; onOpenChange: (open: boolean) => void };

export function KeyboardGuide({ route, split, open, onOpenChange }: Props) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    function show(event: KeyboardEvent) {
      if (event.key !== '?' || event.repeat || event.isComposing || event.defaultPrevented ||
          event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      // Closed custom selects keep their listboxes mounted. Only visible overlays should block help.
      if (!(target instanceof HTMLElement) || target.isContentEditable ||
          target.closest('input,textarea,select,[role=textbox],[role=combobox]') ||
          [...document.querySelectorAll('[role=dialog],dialog[open],[role=menu],[role=listbox]')].some(panel =>
            panel.getClientRects().length && getComputedStyle(panel).visibility !== 'hidden')) return;
      event.preventDefault();
      onOpenChange(true);
    }
    window.addEventListener('keydown', show);
    return () => window.removeEventListener('keydown', show);
  }, [onOpenChange]);

  const current = (group: Group) => group.id === route || group.id === split || (!!split && group.id === 'split');
  const terms = query.trim().toLowerCase().replace(/\b\s*\+\s*(?=\w)/g, ' ').split(/\s+/);
  const visible = [...groups.filter(current), workspace, ...groups.filter(group => !current(group))]
    .map(group => ({
      ...group, rows: group.rows.filter(([action, keys]) => {
        const text = [group.title, action, keys].join(' ').toLowerCase();
        return terms.every(term => /^[a-z0-9]$/.test(term) ? keys.toLowerCase().split(' ').includes(term) : text.includes(term));
      }),
    })).filter(group => group.rows.length);
  return <Dialog open={open} onOpenChange={next => { if (!next) setQuery(''); onOpenChange(next); }}>
    <DialogContent className="keyboard-guide">
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Press <kbd>?</kbd> outside a text field to open this guide.</DialogDescription>
      </DialogHeader>
      <div className="keyboard-guide-search">
        <SearchIcon size={16} aria-hidden="true"/>
        <Input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Search by action, section or key" aria-label="Find shortcuts"/>
      </div>
      <div className="keyboard-guide-list" tabIndex={0} role="region" aria-label="Shortcuts by section">
        {visible.map(({ id, title, icon: Icon, rows }) => (
          <section key={id} data-current={id === route || id === split}>
            <h3><Icon size={16} aria-hidden="true"/>{title}</h3>
            <dl>{rows.map(([action, keys]) => <div key={action}>
              <dt>{action}</dt>
              <dd>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dd>
            </div>)}</dl>
          </section>
        ))}
        {!visible.length && <p role="status">No matching shortcuts. Try a section name or a single key.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
