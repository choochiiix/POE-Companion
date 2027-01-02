import type { SkillGem } from '../skills-types';

export function GemTraits({ gem, byClass }: { gem: SkillGem; byClass: boolean }) {
  const tags = gem.tagLabels.filter(tag => !/^(dexterity|strength|intelligence|grants active skill)$/i.test(tag));
  const kind = gem.card?.type || tags[0] || (gem.gemType === 'spirit' ? 'Spirit gem' : 'Active skill');
  const other = tags.filter(tag => tag !== kind);
  const trait = other.find(tag => ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical'].includes(tag)) ?? other[0];
  return <small className="skill-gallery-role">
    {byClass && !!gem.craftingLevel && <span className="skill-tier">T{gem.craftingLevel}</span>}
    {kind}{trait && <> · <span data-trait={trait}>{trait}</span></>}
    {!gem.selectable && ' · granted/internal'}
  </small>;
}
