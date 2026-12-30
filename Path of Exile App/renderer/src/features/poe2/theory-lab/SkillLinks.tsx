import { Button } from '@/components/ui/button';
import { ArrowUpRight, CloseIcon, Plus } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { supportSockets } from '../skills-model';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { SupportAnalysisRow } from './support-analysis';

type Props = {
  group?: SkillGroupSave;
  rows: SupportAnalysisRow[];
  selected?: number;
  onBrowse: (socket?: number) => void;
  onRemove?: (id: string) => void;
};

/** Only the sandbox is editable here. A character trial has a separate draft. */
export function SkillLinks({ group, rows, onBrowse, onRemove, selected }: Props) {
  const linked = group?.supports ?? [];
  const slots = supportSockets(linked, group?.supportMetadata);
  const find = (id: string) => rows.find(row => row.support.id === id);
  const occupied = [...slots.filter(Boolean), ...linked.slice(slots.length)];
  return (
    <section className="theory-linked-supports"
      aria-label={onRemove ? 'Sandbox support plan' : 'Current build supports'}>
      <div className="theory-linked-heading">
        <span className="trial-set" aria-live="polite">
          {!onRemove && <span>Current build</span>}
          <strong>{linked.length} / 5 supports</strong>
        </span>
        <Button size="sm" variant="ghost" onClick={() => onBrowse()}>
          {onRemove ? 'Browse supports' : 'Edit links'}<ArrowUpRight size={13} />
        </Button>
      </div>
      <div className="theory-sockets">
        {slots.map((id, i) => {
          const row = find(id);
          const name = row?.support.name ?? id;
          const remove = !!id && !!onRemove;
          const label = remove ? 'Remove support ' + name
            : id ? 'Inspect ' + name : 'Browse supports · socket ' + (i + 1);
          return (
            <button key={i} type="button" title={label} aria-label={label}
              data-selected={!id && selected === i + 1}
              data-state={id ? row?.state ?? 'unverified' : 'empty'}
              onClick={() => remove ? onRemove(id) : onBrowse(id ? undefined : i + 1)}>
              {id ? <Artwork name={name} src={row?.support.icon} kind="support"/> : <Plus size={17}/>}
              {remove && <span><CloseIcon size={14}/></span>}
            </button>
          );
        })}
      </div>
      {!!occupied.length && <ul className="theory-linked-copy">
        {occupied.map((id, index) => {
          const row = find(id);
          const status = row?.disabled ? 'Disabled' : row?.state === 'eligible' ? 'Compatible'
            : row?.state === 'ineligible' ? 'Blocked' : 'Needs review';
          return <li key={id + index} data-warning={status !== 'Compatible'}>
            <strong>{row?.support.name ?? id}</strong> <span>{status}</span>
            {status !== 'Compatible' && row?.reasons[0] && <small>{row.reasons[0]}</small>}
          </li>;
        })}
      </ul>}
    </section>
  );
}
