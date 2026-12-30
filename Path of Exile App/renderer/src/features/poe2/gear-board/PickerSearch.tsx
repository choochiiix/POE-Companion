import { useRef } from 'react';
import { Input } from '@/components/ui/input';
import { CloseIcon, SearchIcon } from '@/components/ui/icons';

export function PickerSearch({ text, update, label, placeholder }: {
  text: string; update: (value: string) => void; label: string; placeholder: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="ep-search">
    <SearchIcon size={16}/>
    <Input ref={input} type="search" aria-label={label} value={text} placeholder={placeholder}
      onChange={e => update(e.target.value)}/>
    {text && <button type="button" aria-label="Clear search" onClick={() => {
      update(''); input.current?.focus();
    }}><CloseIcon size={15}/></button>}
  </div>;
}
