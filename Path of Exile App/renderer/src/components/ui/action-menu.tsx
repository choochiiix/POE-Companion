import { useRef, type ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { Button } from './button';
import { ChevronDown } from './icons';

type Action = {
  label: string;
  icon?: ReactNode;
  description?: string;
  onSelect: (trigger: HTMLButtonElement) => void;
};

export function ActionMenu({ label, actions, selected, className }: {
  label: string;
  actions: Action[];
  selected?: string;
  className?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  // Finish dismissing the menu before an action opens a dialog or moves focus.
  const pending = useRef<Action | undefined>(undefined);
  return <DropdownMenu.Root modal={false}>
    <DropdownMenu.Trigger asChild>
      <Button ref={trigger} variant="outline" className={className} data-active={!!selected}>
        {selected || label}<ChevronDown size={14} aria-hidden="true"/>
      </Button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="action-menu" aria-label={label} align="end"
        collisionPadding={10} sideOffset={5} onCloseAutoFocus={event => {
          const action = pending.current;
          pending.current = undefined;
          if (!action || !trigger.current) return;
          event.preventDefault();
          trigger.current.focus({ preventScroll: true });
          action.onSelect(trigger.current);
        }}>
        {actions.map(action => <DropdownMenu.Item className="action-menu-item" key={action.label}
          aria-current={selected === action.label ? 'page' : undefined} textValue={action.label}
          aria-label={action.label} onSelect={() => { pending.current = action; }}>
          {action.icon}
          <span>{action.label}{action.description && <small>{action.description}</small>}</span>
        </DropdownMenu.Item>)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}
