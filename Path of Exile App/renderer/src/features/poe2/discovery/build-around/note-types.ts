/** Optional, attributed research cues for items with no modifier rows in the pinned catalog.
 * These summaries never populate equipment rolls or enter the calculation model. */
export type UniqueNote = {
  url: string;
  lines: string[];
  weapon?: string;
  grants?: string[];
  /** Only the base type and its implicit properties have been verified. */
  baseType?: string;
};
