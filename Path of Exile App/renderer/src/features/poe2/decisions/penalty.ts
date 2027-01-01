type PenaltySource = { penalty: number };

export function penaltyText(encounter: PenaltySource, draft?: { encounter: PenaltySource; text: string }) {
  return draft?.encounter === encounter ? draft.text : String(encounter.penalty);
}

export function parsePenalty(text: string): number | null {
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= -200 && value <= 0 ? value : null;
}
