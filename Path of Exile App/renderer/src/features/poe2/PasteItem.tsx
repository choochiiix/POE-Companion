import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTitle, DialogDescription, DialogContent } from '@/components/ui/dialog';
import type { Build } from './platform';
import { ClipboardInbox } from './paste-inbox/ClipboardInbox';

export function PasteItem(_props: { build: Build }) {
  const [open, set] = useState(false);
  return <>
    <Button variant="outline" onClick={() => set(true)}>Paste item</Button>
    <Dialog open={open} onOpenChange={set}>
      <DialogContent className="experiment-dialog item-paste-dialog clipboard-inbox-dialog">
        <DialogTitle>Clipboard inbox</DialogTitle>
        <DialogDescription>English equipment only. Paste multiple items for review, then choose which references to save or compare with the active build. Simple global lines and pinned base stats count; variants, local rolls, quality and sockets remain unverified.</DialogDescription>
        {open && <ClipboardInbox onNavigate={() => set(false)}/>}
      </DialogContent>
    </Dialog>
  </>;
}
