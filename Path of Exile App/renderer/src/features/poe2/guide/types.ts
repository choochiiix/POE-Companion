import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { SkillsSnapshot } from '../skills-types';
import type { ItemCatalogData } from '../items-types';
import type { Poe2CharacterData } from '../character-model';
import type { Sources } from '../canvas/types';
import type { Note } from '../notes/types';
import type { Encounter } from '../advisor/types';
import type { ItineraryStep } from './itinerary-model';

export type GuideData = Poe2CalculationData & { characters: Poe2CharacterData; skills: SkillsSnapshot; items: ItemCatalogData };
export type GuideContext = {
  build: Build; name: string; data: GuideData; sources: Sources; encounter: Encounter; notes: Note[];
  stages: { name: string; level: number; build: Build }[];
  itinerary?: ItineraryStep[];
};
export const sections = ['portrait','skills','gear','tree','progression','combat','notes'] as const;
export type Section = typeof sections[number];
