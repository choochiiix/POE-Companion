import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Check, RotateCcw } from '@/components/ui/icons';
import { definition, modifierLevel } from '../../../../crafting-engine/poe2/engine.ts';
import { tierLabel } from '../../../../crafting-engine/poe2/pool-inspection.ts';
import { choose, reroll } from '../../../../crafting-engine/poe2/workshop.ts';
import { CraftArt } from './CurrencyPicker';
import type { Library, SessionState } from './workshop-model';

export function WellOfSouls({ open, setOpen, current, library, act }: {
  open: boolean; setOpen: (open: boolean) => void; current: SessionState; library: Library;
  act: (action: string, value?: string) => boolean;
}) {
  const { pending, base } = current.session.item;
  const [choice, select] = useState('');
  const [announcement, announce] = useState('');
  const firstOffer = useRef<HTMLInputElement>(null);
  useEffect(() => {
    select('');
    if (!open) return;
    const frame = requestAnimationFrame(() => firstOffer.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [pending?.offerId, pending?.rerollsUsed, open]);
  if (!pending?.options.length) return null;
  const valid = pending.options.some(o => o.id === choice);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="ws-dialog ws-well" onCloseAutoFocus={event => {
      event.preventDefault();
      const target = document.querySelector<HTMLElement>('.ws-open-well') ??
        document.querySelector<HTMLElement>('#poe2CraftingPanel .poe2-craft-item');
      target?.focus({ preventScroll: true });
    }}>
      <div className="ws-intro"><CraftArt entry={library.get(pending.sourceId)} size={52}/>
        <div><span className="eyebrow">{base.name} · {pending.lockedSide}</span>
          <DialogTitle>Well of Souls</DialogTitle></div>
      </div>
      <DialogDescription>Choose one Desecrated modifier. Values stay hidden until you confirm.
        Closing this panel keeps these choices.</DialogDescription>
      <fieldset className="ws-offers">
        <legend className="sr-only">Available {pending.lockedSide} choices</legend>
        {pending.options.map((offer, i) => {
          const mod = definition(current.engine, offer.modId);
          return <label key={offer.id} data-selected={choice === offer.id}>
            <span className="ws-offer-check">
              <input ref={i === 0 ? firstOffer : undefined} type="radio" name="well-option" value={offer.id} checked={choice === offer.id}
                onChange={() => select(offer.id)} />
              {offer.side} {i + 1} · level {modifierLevel(current.engine, mod)}
            </span>
            <strong>{mod.name || mod.id}</strong>
            <span className="ws-offer-effect">{mod.text}</span>
            <small>{mod.domain === 'desecrated' ? 'Abyss exclusive' : 'Regular pool'} · {tierLabel(current.engine, mod)}</small>
            <small>{mod.tags.filter(t => t !== 'unveiled_mod').join(' · ').replaceAll('_', ' ')}</small>
          </label>;
        })}
      </fieldset>
      <div className="ws-actions">
        {pending.echoes && (pending.rerollsUsed ? <span>Echoes used · no rerolls left</span> :
          <Button variant="outline" aria-label="Reroll once" onClick={() => {
            if (act(reroll)) {
              select('');
              announce('Offers refreshed. Abyssal Echoes reroll spent. Choose a new offer.');
            }
          }}>
            <CraftArt entry={library.get('Omen of Abyssal Echoes')} size={26}/>
            <RotateCcw/>Reroll once
          </Button>)}
        <Button variant="ghost" onClick={() => setOpen(false)}>Decide later</Button>
        <Button disabled={!valid} onClick={() => { if (act(choose, choice)) setOpen(false); }}>
          <Check/>Confirm choice
        </Button>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </DialogContent>
  </Dialog>;
}
