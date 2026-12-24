import type { ReactNode } from 'react';
import type { ResearchRecord } from './research-model';

export function ResearchText({ text, resolve, onOpen }: {
  text: string;
  resolve: (label: string) => ResearchRecord | undefined;
  onOpen: (id: string) => void;
}) {
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) {
    const start = match.index ?? 0;
    parts.push(text.slice(offset, start));
    const label = match[2] || match[1];
    const target = resolve(match[1]);
    parts.push(target ? <button type="button" key={start} className="poe2-research-inline"
      title={'Read ' + target.name} onClick={() => onOpen(target.id)}>{label}</button> : label);
    offset = start + match[0].length;
  }
  parts.push(text.slice(offset));
  return <>{parts}</>;
}
