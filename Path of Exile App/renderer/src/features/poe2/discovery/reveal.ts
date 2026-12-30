import { openItem } from '../tools';
import type { Hit } from './index';

export function reveal(hit: Pick<Hit, 'kind' | 'route' | 'id'>) {
  if (hit.kind === 'Base' || hit.kind === 'Unique') return openItem(hit.kind, hit.id);
  const selector = hit.kind === 'Glossary' ? '#poe2CompendiumPanel[data-library-ready=true]' : hit.kind === 'Gem' ? '.poe2-skill-result' : hit.kind === 'Passive' ? 'canvas' :
    hit.kind === 'Currency' ? '.ui-panel' : '.poe2-item-card';
  location.hash = hit.route!;
  if (hit.kind === 'Workspace') return;
  let attempts = 0;
  function check() {
    if (location.hash !== '#' + hit.route) return;
    if (document.querySelector('.poe2-page[data-page="' + hit.route + '"]:not([hidden]) ' + selector)) {
      window.dispatchEvent(new CustomEvent('poe2:reveal', { detail: hit }));
    } else if (++attempts < 100) setTimeout(check, 50);
  }
  setTimeout(check, 60);
}
