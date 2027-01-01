import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { Poe2EquipmentSlot } from './character-model';
import type { Build } from './platform';
import { ClipboardInbox } from './paste-inbox/ClipboardInbox';

export function PasteItem({ initialSlot, onNavigate, primary }: {
  build: Build; initialSlot?: Poe2EquipmentSlot; onNavigate?: () => void; primary?: boolean;
}) {
  const [open, set] = useState(false);
  return <>
    <Button className="paste-item-trigger" variant={primary ? 'default' : 'outline'} onClick={() => set(true)}>Paste item</Button>
    <Dialog open={open} onOpenChange={set}>
      <DialogContent className="experiment-dialog item-paste-dialog clipboard-inbox-dialog">
        {open && <ClipboardInbox initialSlot={initialSlot} onNavigate={() => { set(false); onNavigate?.(); }}/>}
      </DialogContent>
    </Dialog>
  </>;
}
