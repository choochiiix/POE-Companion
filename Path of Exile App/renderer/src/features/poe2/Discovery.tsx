import { lazy, Suspense, useEffect, useState } from 'react';
import { SearchIcon } from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '@/components/ui/dialog';

const Palette = lazy(() => import('./discovery/Palette'));

export function Discovery() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('[role=dialog]')) {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return <>
    <Button
      className="utility-search"
      variant="ghost"
      aria-label="Search PoE2"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={() => setOpen(true)}
    >
      <SearchIcon size={15} aria-hidden /><span>Search builds, tools and gear</span><kbd>Ctrl K</kbd>
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="discovery-dialog">
        <DialogHeader>
          <DialogTitle>Search PoE2</DialogTitle>
          <DialogDescription>
            Browse workspaces, offline references, notes and tasks. Press Enter to open the
            selected result.
          </DialogDescription>
        </DialogHeader>
        <Suspense fallback={<p role="status">Opening search…</p>}><Palette close={() => setOpen(false)} /></Suspense>
      </DialogContent>
    </Dialog>
  </>;
}
