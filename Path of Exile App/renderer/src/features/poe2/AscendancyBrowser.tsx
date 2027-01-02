import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Check, LayoutGrid, SearchIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { portraitCell } from './character-model';
import type { Branch } from './tree-layout';
import type { IndexedTreeNode } from './tree-model';

type Props = {
  branches: Branch[];
  art: Map<string, HTMLCanvasElement>;
  nodes: IndexedTreeNode[];
  currentClass: string;
  activeId: string;
  onChoose: (branch: Branch) => void;
};

export function AscendancyBrowser({ branches, art, nodes, currentClass, activeId, onChoose }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const choice = useRef<Branch | null>(null);
  const groups = useMemo(() => {
    if (!open) return [];
    const names = new Map<string, string[]>();
    for (const node of nodes) {
      if (!node.ascendancyId || !node.name || (!node.isNotable && !node.isKeystone)) continue;
      const entries = names.get(node.ascendancyId) ?? [];
      entries.push(node.name);
      names.set(node.ascendancyId, entries);
    }
    return branches.map(branch => ({ branch, names: names.get(branch.id) ?? [] })).sort((a, b) =>
      Number(b.branch.className === currentClass) - Number(a.branch.className === currentClass) ||
      a.branch.className.localeCompare(b.branch.className) || a.branch.name.localeCompare(b.branch.name));
  }, [open, branches, nodes, currentClass]);
  const term = query.trim().toLowerCase();
  const matches = groups.flatMap(({ branch, names }) => {
    const direct = (branch.className + ' ' + branch.name).toLowerCase().includes(term);
    const passive = direct ? undefined : names.find(name => name.toLowerCase().includes(term));
    return direct || passive ? [{ branch, passive }] : [];
  });

  function choose(branch: Branch) {
    choice.current = branch;
    setOpen(false);
  }

  return <Dialog open={open} onOpenChange={next => {
    if (next) { setQuery(''); choice.current = null; }
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button size="sm" variant="outline" aria-label="Browse ascendancies" title="Browse ascendancies"
        className="tree-region-trigger">
        <LayoutGrid size={16} aria-hidden/><span>Ascendancies</span>
      </Button>
    </DialogTrigger>
    <DialogContent className="tree-region-browser" onCloseAutoFocus={event => {
      if (!choice.current) return;
      event.preventDefault();
      onChoose(choice.current);
      choice.current = null;
    }}>
      <header>
        <DialogTitle>Browse ascendancies</DialogTitle>
        <DialogDescription>Focus a region on the tree. Your class and allocated points stay the same.</DialogDescription>
      </header>
      <label className="tree-region-search">
        <SearchIcon size={16} aria-hidden/>
        <Input type="search" value={query} aria-label="Find an ascendancy" placeholder="Class, ascendancy or notable"
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && matches.length === 1 && !event.nativeEvent.isComposing) {
              event.preventDefault();
              choose(matches[0].branch);
            }
          }}/>
        <span role="status">{matches.length} / {groups.length}</span>
      </label>
      <div className="tree-regions" key={query}>
        {matches.map(({ branch, passive }) => {
          const image = art.get(branch.className + portraitCell(branch.id));
          return <button type="button" key={branch.id} data-current={activeId === branch.id}
            onClick={() => choose(branch)}>
            {image ? <canvas width={104} height={104} aria-hidden ref={canvas => {
              canvas?.getContext('2d')?.drawImage(image, 0, 0, 104, 104);
            }}/> : <span className="tree-region-initial" aria-hidden>{branch.name[0]}</span>}
            <span>
              <small>{branch.className}</small>
              <strong>{branch.name}</strong>
              {passive && <span className="tree-region-match">{passive}</span>}
            </span>
            {activeId === branch.id && <Check size={16} aria-label="Current ascendancy"/>}
          </button>;
        })}
        {!matches.length && <p>No matching regions. Try another class or notable.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
