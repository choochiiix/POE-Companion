import { useMemo, useSyncExternalStore } from 'react';
import { ArrowRight, BookMarked, Compass, SkillTreeIcon, Target } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { characterPortrait } from '../character-model';
import { localArt } from '../canvas/source-card-model';
import type { GuideData } from '../guide/types';
import { useLab } from '../intelligence/lab';
import { readLiveNotebook, subscribeNotebook } from '../notes/bridge';
import { openNote } from '../notes/open';
import { useTarget } from '../target/useTarget';
import { requestTargetFocus } from '../target/navigation';
import { useItemVault } from '../item-vault/provider';
import { useItemDataDemand, useItems } from '../ItemWorkspace';
import { destinations, openTool } from '../tools';
import { spotlightActions, type SpotlightAction } from './spotlight-model';
import './spotlight.css';

function ActionArt({ action, portrait }: { action: SpotlightAction; portrait: ReturnType<typeof characterPortrait> }) {
  const icon = localArt(action.icon);
  if (action.artKind === 'portrait' && portrait) {
    return <span className="studio-spotlight-portrait" aria-hidden style={{ backgroundImage: 'url("' + portrait.url + '")', backgroundSize: portrait.size, backgroundPosition: portrait.position }}/>;
  }
  if (icon && action.artKind && action.artKind !== 'portrait') return <Artwork name={action.title} src={icon} kind={action.artKind} />;
  const Icon = action.category === 'Build journal' ? BookMarked : action.tool === 'targetTree' ? SkillTreeIcon : action.category === 'Target build' ? Target : Compass;
  return <span className="studio-spotlight-symbol"><Icon size={26} aria-hidden /></span>;
}

export function Spotlight({ data }: { data: GuideData }) {
  const lab = useLab();
  const pairing = useTarget();
  const vault = useItemVault();
  const target = pairing.target;
  useItemDataDemand(Boolean(target));
  const { data: itemData } = useItems();
  const notebook = useSyncExternalStore(subscribeNotebook, readLiveNotebook);
  const actions = useMemo(() => spotlightActions(lab.build, lab.id, data, target, lab.milestones, notebook.notes, vault.entries, itemData),
    [lab.build, lab.id, data, target, lab.milestones, notebook.notes, vault.entries, itemData]);
  const source = data.characters.classes.find(row => row.name === lab.build.className);
  const portrait = characterPortrait(source, String(lab.build.ascendancy ?? ''));
  if (!actions.length) return null;
  return <section className="studio-spotlight" aria-label="Continue building">
    <header><h2><Compass size={19} aria-hidden /> Continue</h2><small>{actions.length} {actions.length === 1 ? 'next action' : 'next actions'}</small></header>
    <div className="studio-spotlight-cards" data-count={actions.length}>
      {actions.map(action => <button type="button" key={action.id} className="studio-spotlight-card"
        onClick={() => {
          if (action.noteId) openNote(action.noteId);
          else {
            if (action.targetView) requestTargetFocus(action.targetView, {
              ...(action.vaultEntryId ? { vaultEntryId: action.vaultEntryId } : {}),
              ...(action.gemKey ? { gemKey: action.gemKey } : {}),
              ...(action.passiveId ? { passiveId: action.passiveId } : {}),
            });
            openTool(action.tool);
          }
        }}>
        <ActionArt action={action} portrait={portrait}/>
        <span className="studio-spotlight-copy">
          <small>{action.category}</small><strong>{action.title}</strong><span>{action.detail}</span>
          <span className="studio-spotlight-destination">{action.noteId ? 'Open note' : destinations[action.tool][1]} <ArrowRight size={13} aria-hidden /></span>
        </span>
      </button>)}
    </div>
  </section>;
}
