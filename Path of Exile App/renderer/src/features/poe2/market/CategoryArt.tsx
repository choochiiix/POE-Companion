import {
  Boxes,
  BookOpen,
  Compass,
  FlaskConical,
  Gem,
  Hammer,
  Layers,
  FileText,
  Shield,
  Star,
  Tags,
} from '@/components/ui/icons';

const art: Record<string, string> = {
  Currency: 'crafting/currency/divine',
  Abyss: 'crafting/currency/37a593b56800e825a06ec757',
  Essences: 'crafting/currency/7912c40184cb56ecbd899065',
  Breach: 'crafting/currency/850506cd53323a97a689e668',
  Verisium: 'crafting/currency/fa4033818947fb410bf32033',
  Delirium: 'crafting/currency/410e5b1964a0851eb1e843a0',
  Ritual: 'crafting/currency/3b4174f0f50de860f051857a',
  Runes: 'augments/art/abfaaf78c3a8a829275b5e82',
  UniqueWeapons: 'items/art/9b32cf75468f93aef91cf6d8',
  UniqueArmours: 'items/art/1a59c9395b19059272ba8b43',
  UniqueAccessories: 'items/art/9f0597e00a334319f48d73c5',
  UniqueJewels: 'items/art/4f4e8ee152cf8786facdb742',
};
const symbols: Record<string, typeof Gem> = {
  Fragments: Layers,
  UncutGems: Gem,
  LineageSupportGems: Star,
  SoulCores: Boxes,
  Idols: Shield,
  Expedition: Compass,
  Forgemarks: Hammer,
  UniqueFlasks: FlaskConical,
  UniqueCharms: Tags,
  UniqueSanctumRelics: BookOpen,
  UniqueTablets: FileText,
  PrecursorTablets: Layers,
};

export function CategoryArt({ type }: { type: string }) {
  const Icon = symbols[type] ?? Gem;
  return art[type] ? (
    <img alt="" loading="lazy" src={'/poe2/' + art[type] + '.webp'} />
  ) : (
    <Icon size={17} aria-hidden />
  );
}
