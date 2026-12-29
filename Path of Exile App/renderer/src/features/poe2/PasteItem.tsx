import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTitle, DialogDescription, DialogContent } from '@/components/ui/dialog';
import type { Build } from './platform';
import { ClipboardInbox } from './paste-inbox/ClipboardInbox';

export function PasteItem({ onNavigate }: { build: Build; onNavigate?: () => void }) {
  const [open, set] = useState(false);
  return <>
    <Button className="paste-item-trigger" variant="outline" onClick={() => set(true)}>Paste item</Button>
    <Dialog open={open} onOpenChange={set}>
      <DialogContent className="experiment-dialog item-paste-dialog clipboard-inbox-dialog">
        <DialogTitle>Paste item</DialogTitle>
        <DialogDescription>Compare a drop with your active build. Pasting keeps your equipment unchanged.</DialogDescription>
        {open && <ClipboardInbox onNavigate={() => { set(false); onNavigate?.(); }}/>}
      </DialogContent>
    </Dialog>
  </>;
}
