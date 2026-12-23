import { useId } from 'react';
import type { ItemRecord } from './items-types';
import './catalog-emblem.css';

type Crest = { silhouette: string; etching: string; accent?: string };

const crests: Record<string, Crest> = {
  ring: {
    silhouette:'M33 29 40 17 50 13 60 17 67 29 61 40 A23 23 0 1 1 39 40Z M50 47 A14 14 0 1 0 50 75 A14 14 0 1 0 50 47Z',
    etching:'M40 17 43 29 50 36 57 29 60 17 M33 29H67 M50 13V36 M29 59A21 21 0 0 0 44 82 M71 59A21 21 0 0 1 56 82',
    accent:'M40 28 50 16 60 28 50 36Z',
  },
  amulet: {
    silhouette:'M22 22Q50 50 78 22L75 39 60 53 57 59 66 72 50 88 34 72 43 59 40 53 25 39Z M31 36 50 47 69 36 58 49 50 58 42 49Z',
    etching:'M22 22 50 47 78 22 M28 32 34 34 M38 40 44 42 M66 34 72 32 M50 59 40 72 50 84 60 72Z M45 67 55 77 M55 67 45 77',
    accent:'M50 58 59 71 50 84 41 71Z',
  },
  jewel: {
    silhouette:'M31 18 50 11 69 18 82 39 75 65 50 88 25 65 18 39Z',
    etching:'M31 18 38 38 26 55 25 65 M69 18 62 38 74 55 75 65 M50 11 38 38 50 80 62 38 50 11 M18 39 38 38 62 38 82 39 M26 55 50 80 74 55',
    accent:'M50 20 63 39 50 67 37 39Z',
  },
  talisman: {
    silhouette:'M50 13 64 23 75 40 67 55 75 67 60 82 50 90 40 82 25 67 33 55 25 40 36 23Z M50 23 42 37 50 45 58 37Z',
    etching:'M50 47 37 60 50 82 63 60Z M33 55 40 45 M67 55 60 45 M37 60 29 67 M63 60 71 67 M40 70 60 70 M44 26 34 39 M56 26 66 39',
    accent:'M50 47 58 60 50 77 42 60Z',
  },
  helmet: {
    silhouette:'M25 37Q26 14 50 13Q74 14 75 37L80 52 73 72 60 85 58 58 50 65 42 58 40 85 27 72 20 52Z',
    etching:'M50 13V40 M26 35 39 29 50 40 61 29 74 35 M24 48 37 43 47 49 42 56 28 52Z M76 48 63 43 53 49 58 56 72 52Z M30 58 37 72 M70 58 63 72 M50 42V62',
    accent:'M50 21 55 34 50 40 45 34Z',
  },
  armour: {
    silhouette:'M28 19 40 14 50 22 60 14 72 19 86 35 77 53 67 47 64 81 50 89 36 81 33 47 23 53 14 35Z',
    etching:'M40 14 43 31 50 36 57 31 60 14 M25 23 35 39 23 45 18 36 M75 23 65 39 77 45 82 36 M33 47 42 41 50 45 58 41 67 47 M50 45V80 M38 56 50 62 62 56 M38 66 50 72 62 66 M38 76 50 82 62 76',
    accent:'M50 37 58 43 50 52 42 43Z',
  },
  belt: {
    silhouette:'M16 34Q50 42 84 34L88 64Q50 72 12 64Z M39 36 61 36 66 44 66 62 61 69 39 69 34 62 34 44Z M42 44H58V61H42Z',
    etching:'M18 42 32 45 M68 45 82 42 M18 57 32 59 M68 59 82 57 M38 43 42 39 58 39 62 43V62L58 65H42L38 62Z M48 44V61 M52 53H61 M25 50V53 M74 50V53',
    accent:'M45 47 50 42 55 47 50 52Z',
  },
  gloves: {
    silhouette:'M30 79 25 63 20 50 19 38 24 34 32 48 30 23 36 19 43 42 44 15 51 14 56 40 60 21 66 22 68 44 74 32 80 35 77 57 66 79 61 88 39 88Z',
    etching:'M31 50 42 60 47 48 56 46 64 51 70 44 M26 60 39 66 50 63 63 67 73 58 M36 71 50 75 64 71 M37 79H63 M44 21V39 M61 30V41 M49 53 53 58 57 53 53 49Z',
    accent:'M50 50 56 56 50 64 44 56Z',
  },
  boots: {
    silhouette:'M43 14 70 14 67 48 62 62 83 71 88 84 18 84 12 77 20 68 39 60 36 39Z',
    etching:'M42 21H62L58 47 49 61 38 60 M39 34 63 39 M39 34 48 43 65 29 M49 61 58 67 71 70 M18 74 32 78 72 78 83 81 M32 67 37 72 M38 62 45 71',
    accent:'M50 20 58 26 50 32 43 26Z',
  },
  shield: {
    silhouette:'M50 11 80 25 76 57Q69 78 50 90Q31 78 24 57L20 25Z',
    etching:'M50 19 73 30 69 54Q64 72 50 81Q36 72 31 54L27 30Z M50 26V75 M33 37 67 63 M67 37 33 63 M50 35 60 50 50 65 40 50Z',
    accent:'M50 35 59 50 50 65 41 50Z',
  },
  buckler: {
    silhouette:'M50 12 71 18 88 39 89 61 71 81 50 88 29 81 11 61 12 39 29 18Z',
    etching:'M50 22A28 28 0 1 1 50 78A28 28 0 1 1 50 22Z M50 29 71 50 50 71 29 50Z M50 15V29 M85 50H71 M50 85V71 M15 50H29',
    accent:'M50 37 63 50 50 63 37 50Z',
  },
  focus: {
    silhouette:'M50 11 59 32 75 20 71 42 90 50 70 59 78 78 59 69 50 90 41 69 22 78 30 59 10 50 29 42 25 20 41 32Z',
    etching:'M50 22 65 35 78 50 65 65 50 78 35 65 22 50 35 35Z M50 32L68 50 50 68 32 50Z M50 22V32 M78 50H68 M50 78V68 M22 50H32',
    accent:'M50 35 65 50 50 65 35 50Z',
  },
  sword: {
    silhouette:'M77 13 86 14 85 23 48 64 52 70 46 76 36 68 23 83 17 83 15 77 30 62 22 54 28 48 35 53Z',
    etching:'M77 20 40 59 M43 61 82 16 M27 54 46 70 M18 77 32 63 M22 74 27 77 M31 65 35 70',
    accent:'M77 13 86 14 85 23 48 64 40 57Z',
  },
  dagger: {
    silhouette:'M74 13Q84 32 62 51L48 64 52 71 46 76 38 68 25 84 18 84 15 78 30 62 23 56 29 50 36 55 50 39Q65 29 74 13Z',
    etching:'M74 20Q70 41 43 61 M70 29 54 46 M29 56 46 71 M22 76 28 79 M27 70 33 73',
    accent:'M74 13Q84 32 62 51L48 64 41 58Q65 35 74 13Z',
  },
  axe: {
    silhouette:'M64 12 84 18 88 33 81 47 66 50 56 40 49 51 26 86 18 87 14 80 45 36 43 30 26 23 29 15 44 16 54 25Z',
    etching:'M66 17 78 22 82 32 77 41 67 44 57 35 M45 30 54 36 M21 80 48 40 M24 72 31 75 M29 64 36 67 M34 56 41 59',
    accent:'M64 12 84 18 88 33 81 47 66 50 56 40 67 44 77 41 82 32 78 22Z',
  },
  mace: {
    silhouette:'M62 12 81 16 89 30 84 46 68 51 58 44 50 54 25 86 18 86 14 79 45 45 53 35 50 25Z',
    etching:'M62 18 76 20 83 31 78 42 68 45 58 38 57 28Z M62 18 67 31 83 31 M67 31 68 45 M57 28 67 31 M21 79 48 49 M26 72 32 76 M31 66 37 70 M37 59 43 64',
    accent:'M67 20 76 31 67 42 59 31Z',
  },
  spear: {
    silhouette:'M78 9 87 13 80 34 62 47 59 43 25 88 17 88 14 82 51 37 49 32 67 15Z',
    etching:'M78 15 70 30 56 39 M85 15 70 30 63 44 M20 82 54 42 M26 74 32 77 M33 65 38 68 M40 56 45 59',
    accent:'M78 9 87 13 80 34 62 47 70 30Z',
  },
  claw: {
    silhouette:'M19 44 30 33 45 34 57 20 61 8 67 15 68 30 59 49 75 22 80 14 84 23 80 42 67 61 84 47 90 41 91 52 80 72 64 83 40 80 26 67Z',
    etching:'M25 45 40 43 53 56 46 72 34 65Z M43 41 55 32 61 17 M57 59 74 40 80 23 M65 71 82 57 M42 52 49 60 42 67 35 60Z',
    accent:'M30 42 41 43 49 53 38 65 28 53Z',
  },
  staff: {
    silhouette:'M50 10 64 17 68 31 58 43 56 79 51 90 45 79 44 43 32 31 36 17Z M50 18 41 24 41 31 50 39 59 31 59 24Z',
    etching:'M36 17 41 24 M64 17 59 24 M50 10V18 M32 31 41 31 M68 31 59 31 M44 43 56 43 M46 52 54 56 M46 63 54 67 M46 74 54 78',
    accent:'M50 20 58 29 50 38 42 29Z',
  },
  wand: {
    silhouette:'M68 13 83 16 84 31 73 43 63 40 27 86 18 88 15 79 59 34 57 25Z',
    etching:'M68 20 76 22 77 29 70 35 63 31 64 25Z M22 80 60 41 M28 73 34 77 M37 62 43 66 M46 51 52 55',
    accent:'M68 18 78 23 76 33 66 37 61 27Z',
  },
  sceptre: {
    silhouette:'M50 9 70 20 73 35 60 47 56 80 50 90 44 80 40 47 27 35 30 20Z M50 20 39 27 40 34 50 41 60 34 61 27Z',
    etching:'M30 20 39 27 M70 20 61 27 M50 9V20 M27 35 40 34 M73 35 60 34 M40 47 60 47 M45 55 55 60 M45 66 55 71 M46 78H54',
    accent:'M50 21 61 30 50 40 39 30Z',
  },
  bow: {
    silhouette:'M73 10Q87 29 79 48Q74 65 46 78L25 88 32 75 38 66Q55 59 65 44 73 26 60 17L53 13Z',
    etching:'M64 17Q78 32 67 50Q56 66 37 75 M73 13 26 86 M31 74 40 79 M40 69 48 73 M64 47 71 50 M69 37 76 39 M53 45 76 45 69 40 M76 45 69 50 M28 45H75',
    accent:'M73 10Q87 29 79 48L72 43Q78 27 64 17Z',
  },
  crossbow: {
    silhouette:'M22 17 32 40 48 43 68 33 80 14 85 18 79 49 57 52 53 61 60 85 49 90 42 86 41 60 32 52 15 45 13 25Z',
    etching:'M22 22 36 45 48 49 74 42 81 22 M13 25 50 56 85 18 M48 53 49 82 M39 62 54 59 M42 72 56 68 M49 23V55 M43 31 49 23 55 31',
    accent:'M48 43 57 51 49 61 40 51Z',
  },
  quiver: {
    silhouette:'M35 37 67 37 63 81 46 89 30 75Z M38 36 24 13 31 10 44 30 42 36Z M49 36 49 12 55 8 60 12 54 36Z M61 36 74 13 82 9 84 17 68 38Z',
    etching:'M36 44 62 44 M35 51 61 51 M33 69 62 55 M32 75 63 61 M45 52 51 60 45 68 39 60Z M46 78 53 83 M26 16 39 30 M77 17 68 30',
    accent:'M46 52 52 60 46 68 40 60Z',
  },
  flail: {
    silhouette:'M72 12 85 24 82 40 68 49 55 41 50 28 57 17Z M35 42 42 45 45 52 30 85 22 89 15 84 17 76Z',
    etching:'M72 17 79 25 77 36 68 43 60 37 56 28 62 22Z M58 42 52 49 48 45 52 38 M52 49 45 54 41 49 46 45 M20 81 37 49 M23 73 29 77 M29 64 35 69 M65 23 74 34 M76 24 65 37',
    accent:'M72 19 79 28 69 41 59 29Z',
  },
  trap: {
    silhouette:'M18 31 33 21 67 21 82 31 79 70 65 81 35 81 21 70Z M50 33 37 48 50 66 63 48Z',
    etching:'M24 35 76 35 M24 67 76 67 M33 24 35 35 M67 24 65 35 M31 41 31 61 M69 41 69 61 M35 74 65 74 M43 28H57 M50 33V66',
    accent:'M50 35 61 48 50 64 39 48Z',
  },
};

function crestName(record: ItemRecord) {
  const name = record.itemClass.toLowerCase();
  if (name.includes('body armour')) return 'armour';
  if (name.includes('buckler') || name.includes('targe')) return 'buckler';
  if (name.includes('shield')) return 'shield';
  if (name.includes('crossbow')) return 'crossbow';
  if (name.includes('staff')) return 'staff';
  if (name.includes('heist')) return 'trap';
  return Object.keys(crests).find(key => name.includes(key)) ?? 'focus';
}

export function CatalogEmblem({ record }: { record: ItemRecord }) {
  const id = useId();
  const crest = crests[crestName(record)];
  const label = record.name + ' · artwork unavailable, showing ' + record.category + ' category symbol';
  return <svg className="catalog-emblem" data-rarity={record.rarity.toLowerCase()} viewBox="0 0 100 100" role="img" aria-label={label}>
    <title>{label}</title>
    <defs>
      <radialGradient id={id+'halo'}>
        <stop offset="0" stopColor="var(--emblem-metal)" stopOpacity=".2"/>
        <stop offset=".75" stopColor="var(--emblem-metal)" stopOpacity=".045"/>
        <stop offset="1" stopColor="var(--emblem-metal)" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'metal'} x1="0" y1="0" x2=".9" y2="1">
        <stop offset="0" stopColor="var(--emblem-shine)"/>
        <stop offset=".25" stopColor="var(--emblem-metal)"/>
        <stop offset=".49" stopColor="var(--emblem-shadow)"/>
        <stop offset=".69" stopColor="var(--emblem-metal)"/>
        <stop offset="1" stopColor="var(--emblem-shadow)"/>
      </linearGradient>
      <linearGradient id={id+'gem'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--emblem-shine)"/>
        <stop offset=".55" stopColor="var(--emblem-metal)"/>
        <stop offset="1" stopColor="var(--emblem-shadow)"/>
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill={'url(#'+id+'halo)'}/>
    <circle cx="50" cy="50" r="43" fill="none" stroke="var(--emblem-metal)" strokeOpacity=".25" strokeWidth=".6"/>
    <circle cx="50" cy="50" r="47" fill="none" stroke="var(--emblem-metal)" strokeOpacity=".17" strokeDasharray="2 5" strokeWidth=".8"/>
    <path d="M50 2v7M50 91v7M2 50h7M91 50h7M19 19l4 4m54 54 4 4m0-62-4 4M23 77l-4 4" fill="none" stroke="var(--emblem-metal)" strokeOpacity=".34" strokeWidth="1"/>
    <path d={crest.silhouette} transform="translate(0 2)" fill="#000" opacity=".48" fillRule="evenodd"/>
    <path d={crest.silhouette} fill={'url(#'+id+'metal)'} fillRule="evenodd" stroke="var(--emblem-shine)" strokeOpacity=".72" strokeWidth="1.15" strokeLinejoin="round"/>
    {crest.accent&&<path d={crest.accent} fill={'url(#'+id+'gem)'} fillOpacity=".8" stroke="var(--emblem-shine)" strokeOpacity=".6" strokeWidth=".7" strokeLinejoin="round"/>}
    <path d={crest.etching} transform="translate(0 .7)" fill="none" stroke="var(--emblem-shadow)" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={crest.etching} fill="none" stroke="var(--emblem-shine)" strokeOpacity=".7" strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
