// Relative magnitude for the map only. No assumptions about condition uptime or build totals.
export interface StatAmount {
  key: string;
  value: number;
  penalty: boolean;
}

const condition = /\b(?:if|while|when|whenever|unless|against|after|during|for each|for every|per (?!second\b)|for \d+ (?:seconds?|metres?)\b)/i;
const amount = /[+\-−]?(?:\d+(?:\.\d+)?|\.\d+)%?/g;

export function statAmount(text: string, family?: RegExp): StatAmount | undefined {
  // The benefit may precede or follow a condition. Never use the number of
  // charges, seconds, etc. in that condition as the size of the benefit.
  const valueText = text.toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/^(?:if|while|when|whenever|after|during|against)\b[^,]*,\s*/, '')
    .split(condition, 1)[0].trim();
  if (family && !family.test(valueText)) return;
  const token = valueText.match(amount)?.[0];
  if (!token || /\b(?:at least|up to|within|every|more than|less than)\s*$/.test(valueText.split(token, 1)[0])) return;
  const number = Number(token.replace('−', '-').replace('%', ''));
  if (!Number.isFinite(number) || !number) return;
  const negative = number < 0 || /\b(?:less|reduced|decreased|loses?|sacrifice|spend)\b/.test(valueText);
  const incomingAilment = /\b(?:effect|duration|magnitude) of (?:chill|shock|ignite|freeze|bleeding|poison|ailments?) on you\b/.test(valueText);
  const lowerIsBetter = incomingAilment || /\b(?:damage taken|costs?|enemy [\w ]*resistances?|enemies have|penalty)\b/.test(valueText)
    && !/\b(?:penetrates?|recouped|as extra|cost efficiency)\b/.test(valueText);

  // Compare like units and operations. Colour-specific equivalents share a scale,
  // but maximum resistance, penetration and ordinary resistance do not.
  const key = valueText.replace(amount, n => n.endsWith('%') ? '#%' : '#')
    .replace(/\b(?:cold|fire|lightning)\b/g, 'element')
    .replace(/\b(?:attack|cast) speed\b/g, 'action speed')
    .replace(/^body armour grants /, '')
    .replace(/\b(?:recently|for attacks|for spells)\b/g, '').trim();
  return { key, value: Math.abs(number), penalty: negative !== lowerIsBetter };
}

export function magnitudeScale(samples: Map<string, number[]>) {
  const high = new Map<string, number>();
  for (const [key, values] of samples) {
    if (values.length < 2) continue;
    values.sort((a, b) => a - b);
    const max = values[values.length - 1];
    if (max === values[0]) continue;
    // Use a high percentile so a single outlier cannot turn the whole map cold.
    // A long tail of identical minor passives still needs headroom for a notable.
    const p95 = values[Math.ceil(values.length * .95) - 1];
    high.set(key, Math.max(p95, values[0] * 2));
  }
  return (amount?: StatAmount) => {
    if (!amount) return .16;
    if (amount.penalty) return .07;
    const reference = high.get(amount.key);
    if (!reference) return .31;
    const ratio = amount.value / reference;
    return .08 + .82 * Math.min(ratio, 1) ** 1.3 + .1 * Math.max(0, 1 - 1 / ratio);
  };
}
