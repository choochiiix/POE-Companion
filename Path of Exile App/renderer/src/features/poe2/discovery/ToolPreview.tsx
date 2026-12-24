import { useEffect, useState } from 'react';
import { CharacterIcon, ChevronRight, ExternalLink, SkillTreeIcon } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { fetchJson } from '@/adapters/api';
import { characterPortrait, type Poe2CharacterData } from '../character-model';
import type { Build } from '../platform';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import { destinations, type Tool } from '../tools';
import { entry, type Hit } from './index';

type Examples = { kind: 'Gem' | 'Base' | 'Unique' | 'Currency'; id: string; name: string; icon: string; category: string; route: string; gemKind?: 'skill' | 'support' };
// Representative IDs, labels and artwork paths from the pinned local catalogs.
// These previews are independent of the heavy search indexes.
const examples = {
  spark: { kind: 'Gem', id: 'Metadata/Items/Gems/SkillGemSpark', name: 'Spark', icon: '/poe2/skills/assets/Art/2DArt/SkillIcons/4k/SorceressSpark.webp', category: 'Active skill', route: 'skills', gemKind: 'skill' },
  fireball: { kind: 'Gem', id: 'Metadata/Items/Gem/SkillGemFireball', name: 'Fireball', icon: '/poe2/skills/assets/Art/2DArt/SkillIcons/4k/SorceressGreaterFireball.webp', category: 'Active skill', route: 'skills', gemKind: 'skill' },
  tempo: { kind: 'Gem', id: 'Metadata/Items/Gems/SupportGemArcaneTempo', name: 'Rapid Casting I', icon: '/poe2/skills/assets/Art/2DArt/SkillIcons/Support/4k/FasterCastSupport.webp', category: 'Support gem', route: 'skills', gemKind: 'support' },
  destruction: { kind: 'Gem', id: 'Metadata/Items/Gems/SupportGemControlledDestruction', name: 'Controlled Destruction', icon: '/poe2/skills/assets/Art/2DArt/SkillIcons/Support/4k/ControlledDestructionSupport.webp', category: 'Support gem', route: 'skills', gemKind: 'support' },
  frostbolt: { kind: 'Gem', id: 'Metadata/Items/Gems/SkillGemFrostbolt', name: 'Frostbolt', icon: '/poe2/skills/assets/Art/2DArt/SkillIcons/4k/SorceressFrostbolt.webp', category: 'Active skill', route: 'skills', gemKind: 'skill' },
  quill: { kind: 'Unique', id: 'unique:215', name: 'Quill Rain', icon: '/poe2/items/art/f9dd988824ac6bf6d2e70efe.webp', category: 'Unique bow', route: 'items' },
  ruby: { kind: 'Base', id: 'Metadata/Items/Rings/FourRing3', name: 'Ruby Ring', icon: '/poe2/items/art/f7532be1926ee79087e09abb.webp', category: 'Ring base', route: 'items' },
  shield: { kind: 'Base', id: 'Metadata/Items/Armours/Shields/FourShieldStr1', name: 'Splintered Tower Shield', icon: '/poe2/items/art/f8f14f5331767782cb63f5a3.webp', category: 'Shield base', route: 'items' },
  exalted: { kind: 'Currency', id: 'Metadata/Items/Currency/CurrencyAddModToRare', name: 'Exalted Orb', icon: '/poe2/crafting/currency/exalted.webp', category: 'Currency', route: 'crafting' },
  divine: { kind: 'Currency', id: 'Metadata/Items/Currency/CurrencyModValues', name: 'Divine Orb', icon: '/poe2/crafting/currency/divine.webp', category: 'Currency', route: 'crafting' },
  chaos: { kind: 'Currency', id: 'Metadata/Items/Currency/CurrencyRerollRare', name: 'Chaos Orb', icon: '/poe2/crafting/currency/chaos.webp', category: 'Currency', route: 'crafting' },
  regal: { kind: 'Currency', id: 'Metadata/Items/Currency/CurrencyUpgradeMagicToRare', name: 'Regal Orb', icon: '/poe2/crafting/currency/regal.webp', category: 'Currency', route: 'crafting' },
} as const satisfies Record<string, Examples>;

const routeExamples: Record<string, (keyof typeof examples)[]> = {
  canvas: ['spark', 'tempo', 'quill'],
  studio: ['spark', 'quill', 'ruby'],
  character: ['shield', 'ruby', 'spark'],
  tree: ['spark', 'shield', 'ruby'],
  skills: ['spark', 'tempo', 'destruction'],
  theorycrafting: ['fireball', 'destruction', 'frostbolt'],
  crafting: ['regal', 'exalted', 'ruby'],
  items: ['quill', 'ruby', 'shield'],
  filters: ['ruby', 'shield', 'quill'],
  market: ['divine', 'exalted', 'chaos'],
  compendium: ['frostbolt', 'fireball', 'tempo'],
};

const relatedByRoute: Record<string, Tool[]> = {
  canvas: ['draft', 'compendium', 'interactions', 'target'],
  studio: ['target', 'compare', 'projection', 'roadmap'],
  character: ['stats', 'stress', 'lab', 'target'],
  tree: ['targetTree', 'roadmap', 'stats', 'canvas'],
  skills: ['links', 'trial', 'interactions', 'target'],
  theorycrafting: ['trial', 'interactions', 'mechanics', 'links'],
  crafting: ['recipes', 'simulate', 'bench', 'scout'],
  items: ['scout', 'loadout', 'filters', 'craft'],
  filters: ['items', 'scout', 'craft'],
  market: ['marketCompare', 'portfolio', 'mapping', 'craft'],
  compendium: ['mechanics', 'canvas', 'interactions', 'items'],
  settings: ['overview', 'compendium', 'canvas'],
};

function relatedTools(tool: Tool) {
  const route = destinations[tool][0];
  return [...new Set([...(relatedByRoute[route] ?? []),
    ...(Object.keys(destinations) as Tool[]).filter(candidate => destinations[candidate][0] === route)])]
    .filter(candidate => candidate !== tool && !!destinations[candidate]).slice(0, 3);
}

function string(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export function ActiveBuildPreview({ build, name, active = true }: { build: Build; name: string; active?: boolean }) {
  const [classes, setClasses] = useState<Poe2CharacterData>();
  useEffect(() => {
    let mounted = true;
    fetchJson<Poe2CharacterData>('/poe2/character/classes.json').then(data => { if (mounted) setClasses(data); }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);
  const className = string(build.className);
  const ascendancy = string(build.ascendancy);
  const source = classes?.classes.find(value => value.name === className);
  const portrait = characterPortrait(source, ascendancy);
  const weaponSet = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  const selected = resolveSelectedSkillGroup(build.poe2Skills, weaponSet);
  const skillName = string(selected?.name);
  const knownSkill = Object.values(examples).find(example => example.kind === 'Gem' && example.id === selected?.skillId);
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.length : 0;
  return <div className="discovery-build-preview">
    <div className="discovery-build-art">
      {portrait ? <span aria-hidden style={{ backgroundImage: 'url("' + portrait.url + '")', backgroundSize: portrait.size, backgroundPosition: portrait.position }}/> : <CharacterIcon size={38} aria-hidden />}
    </div>
    <div className="discovery-build-overview">
      <small>{active ? 'Active build' : 'Saved Lab build'}</small>
      <strong>{name}</strong>
      <p>{[className, ascendancy, typeof build.level === 'number' ? 'Level ' + build.level : ''].filter(Boolean).join(' · ') || 'Character details unavailable'}</p>
      <div className="discovery-build-quickstats">
        <span>{knownSkill && <Artwork name={knownSkill.name} src={knownSkill.icon} kind="skill"/>}{skillName || 'No selected skill'}</span>
        <span>Set {weaponSet}</span><span>{groups} groups</span>
      </div>
    </div>
  </div>;
}

export function ToolPreview({ tool, build, buildName, onTool, onReference }: {
  tool: Tool;
  build: Build;
  buildName: string;
  onTool: (tool: Tool) => void;
  onReference: (hit: Hit) => void;
}) {
  const route = destinations[tool][0];
  const sample = routeExamples[route] ?? [];
  const routeLabel = route === 'market' || route === 'crafting' ? 'Currency and crafting references' :
    route === 'skills' || route === 'theorycrafting' ? 'Gem references' :
    route === 'canvas' ? 'Example source cards' : 'Catalog references';
  return <div className="discovery-tool-preview">
    <ActiveBuildPreview build={build} name={buildName} />
    {(route === 'studio' || route === 'character' || route === 'tree') && <section className="discovery-tool-context">
      <SkillTreeIcon size={18} aria-hidden /><span><strong>Build-specific workspace</strong><small>Open this tool using the selected build.</small></span>
    </section>}
    {sample.length > 0 && <section className="discovery-preview-samples">
      <h3>{routeLabel}</h3>
      <div>
        {sample.map(key => {
          const example: Examples = examples[key];
          return <button type="button" key={example.id} className="discovery-sample"
            data-kind={example.kind} title={'Open ' + example.name}
            onClick={() => onReference({ ...entry(example.kind, { id: example.id, name: example.name, icon: example.icon }, example.route, example.category), gemKind: example.gemKind })}>
            <Artwork name={example.name} src={example.icon} kind={example.gemKind ?? 'item'} />
            <strong>{example.name}</strong><small>{example.category}</small>
            <ExternalLink size={11} aria-hidden />
          </button>;
        })}
      </div>
    </section>}
    <section className="discovery-related-tools">
      <h3>Related tools</h3>
      {relatedTools(tool).map(related => <button key={related} type="button" onClick={() => onTool(related)}>
        <span><strong>{destinations[related][1]}</strong><small>{destinations[related][2]}</small></span><ChevronRight size={16} aria-hidden />
      </button>)}
    </section>
  </div>;
}
