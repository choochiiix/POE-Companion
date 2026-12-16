import { useState } from 'react';
import './artwork.css';

type ArtworkProps = {
  src?: string | null;
  name: string;
  kind: 'support' | 'skill' | 'item';
  className?: string;
};

export function Artwork({ src, name, kind, className = '' }: ArtworkProps) {
  const [failed, setFailed] = useState<string>();
  const available = src && src !== failed;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const label = name + ' · artwork unavailable';
  return (
    <span className={'poe2-artwork ' + className} data-kind={kind}
      data-missing={!available} role={available ? undefined : 'img'}
      aria-label={available ? undefined : label} title={available ? undefined : label}>
      {available
        ? <img key={src} src={src} alt="" decoding="async" loading="lazy" onError={() => setFailed(src)} />
        : <b aria-hidden="true">{initials}</b>}
    </span>
  );
}
