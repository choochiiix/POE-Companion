/** Classifications for source records that carry no player calculation effect. */
export function classifySourceNoop(line) {
  if (!line || !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      line.sourceIds[0] !== 'dummy_stat_display_nothing') return undefined;
  const value = line.valuesById?.dummy_stat_display_nothing;
  // The pinned translation uses this sentinel only as a display placeholder.
  // Refuse unexpected non-zero values so a future source change reopens review.
  return value === undefined || value === 0 ? 'source-noop' : undefined;
}
