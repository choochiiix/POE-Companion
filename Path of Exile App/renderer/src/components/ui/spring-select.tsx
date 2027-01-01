import {
  Children,
  isValidElement,
  useLayoutEffect,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type ReactNode,
  type ChangeEvent,
  type InputEvent,
} from 'react';
import { mountSpringDropdown } from '@/adapters/spring-dropdown.js';
import '@/styles/spring-dropdown.css';

type OptionProps = {
  children?: ReactNode;
  value?: string | number;
  label?: string;
  disabled?: boolean;
  hidden?: boolean;
  'data-image'?: string;
  'data-image-size'?: string;
  'data-image-position'?: string;
  'data-description'?: string;
  'data-meta'?: string;
};

function appendOptions(parent: HTMLElement | DocumentFragment, children: ReactNode) {
  for (const child of Children.toArray(children)) {
    if (!isValidElement<OptionProps>(child)) continue;
    const props = child.props;
    if (child.type === 'optgroup') {
      const group = document.createElement('optgroup');
      group.label = props.label || '';
      group.disabled = Boolean(props.disabled);
      group.hidden = Boolean(props.hidden);
      appendOptions(group, props.children);
      parent.append(group);
    } else if (child.type === 'option') {
      const text = Children.toArray(props.children).join('');
      const option = new Option(text, String(props.value ?? text));
      option.disabled = Boolean(props.disabled);
      option.hidden = Boolean(props.hidden);
      for (const key of ['data-image', 'data-image-size', 'data-image-position', 'data-description', 'data-meta'] as const) {
        if (props[key]) option.setAttribute(key, props[key]);
      }
      parent.append(option);
    }
  }
}

/** React owns the host and controlled state. The menu adapter owns the native control and popup. */
export function SpringSelect({
  children,
  value,
  defaultValue,
  onChange,
  onInput,
  className,
  ref,
  ...props
}: ComponentProps<'select'>) {
  const host = useRef<HTMLSpanElement>(null);
  const native = useRef<HTMLSelectElement | null>(null);
  const handlers = useRef({ onChange, onInput });
  handlers.current = { onChange, onInput };

  useLayoutEffect(() => {
    const container = host.current!;
    const select = document.createElement('select');
    for (const [key, setting] of Object.entries(props)) {
      if (typeof setting === 'string' || typeof setting === 'number')
        select.setAttribute(key, String(setting));
    }
    select.className = 'ui-input ' + (className || '');
    select.disabled = Boolean(props.disabled);
    select.required = Boolean(props.required);
    appendOptions(select, children);
    select.value = String(value ?? defaultValue ?? select.value);
    container.append(select);
    native.current = select;
    const change = (event: Event) =>
      handlers.current.onChange?.(event as unknown as ChangeEvent<HTMLSelectElement>);
    const input = (event: Event) =>
      handlers.current.onInput?.(event as unknown as InputEvent<HTMLSelectElement>);
    select.addEventListener('change', change);
    select.addEventListener('input', input);
    const dispose = mountSpringDropdown(select);
    return () => {
      dispose();
      select.removeEventListener('change', change);
      select.removeEventListener('input', input);
      container.replaceChildren();
      native.current = null;
    };
  }, []);

  const previousChildren = useRef(children);
  useLayoutEffect(() => {
    const select = native.current!;
    const previous = select.value;
    if (children !== previousChildren.current) {
      previousChildren.current = children;
      const fragment = document.createDocumentFragment();
      appendOptions(fragment, children);
      select.replaceChildren(fragment);
    }
    select.value = String(value ?? previous);
    select.disabled = Boolean(props.disabled);
    select.required = Boolean(props.required);
    select.className = 'ui-input ' + (className || '');
    if (props.title) select.title = props.title;
    else select.removeAttribute('title');
    if (props['aria-label']) select.setAttribute('aria-label', props['aria-label']);
    for (const key of ['aria-invalid', 'aria-describedby', 'aria-errormessage'] as const) {
      const setting = props[key];
      if (setting == null) select.removeAttribute(key);
      else select.setAttribute(key, String(setting));
    }
    select.dispatchEvent(new Event('spring-select:sync'));
  }, [
    children,
    value,
    props.disabled,
    props.required,
    props.title,
    props['aria-label'],
    props['aria-invalid'],
    props['aria-describedby'],
    props['aria-errormessage'],
    className,
  ]);
  useImperativeHandle(ref, () => native.current!, []);
  return <span ref={host} className="react-spring-select" />;
}
