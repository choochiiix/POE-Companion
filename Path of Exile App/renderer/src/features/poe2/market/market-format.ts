const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const tenth = decimal.format(0.1);

/** Round display values only. Never turn a small nonzero quote into a free item. */
export function marketNumber(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value !== 0 && Math.abs(value) < 0.1)
    return value > 0 ? '<' + tenth : '>' + decimal.format(-0.1);
  return decimal.format(value || 0);
}
