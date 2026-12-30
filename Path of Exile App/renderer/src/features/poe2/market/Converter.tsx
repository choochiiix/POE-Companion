import { useMemo, useState } from 'react';
import type { Item } from '@legacy/market/model.ts';
import { Art, format, unitName } from './shared';
import { convertTotal, conversionRate, isStale, type ConversionLeg } from './convert';
import './converter.css';

function CurrencySelect({
  label,
  value,
  currencies,
  onChange,
}: {
  label: string;
  value: string;
  currencies: Item[];
  onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(
    () =>
      currencies.filter((item) =>
        `${item.name} ${item.baseType ?? ''} ${item.id}`
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase()),
      ),
    [currencies, search],
  );
  const selectedCurrency = currencies.find((item) => item.id === value);
  return (
    <label className="market-converter-field">
      <span className="market-converter-field-label">{label}</span>
      <span className="market-converter-select-row">
        {selectedCurrency && <Art item={selectedCurrency} size={34} />}
        <span className="market-converter-select-controls">
          <input
            aria-label={`Search ${label.toLocaleLowerCase()}`}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter currencies"
          />
          <select
            aria-label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            {!filtered.some((item) => item.id === value) && value && (
              <option value={value}>
                {currencies.find((item) => item.id === value)?.name ?? value}
              </option>
            )}
            {filtered.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
                {item.variant ? ` · ${item.variant}` : ''}
              </option>
            ))}
            {!filtered.length && <option value="">No matching currencies</option>}
          </select>
        </span>
      </span>
    </label>
  );
}

export function Converter({ currencies, quote }: { currencies: Item[]; quote: string }) {
  const usable = useMemo(
    () => [...currencies].sort((a, b) => a.name.localeCompare(b.name)),
    [currencies],
  );
  const [targetId, setTargetId] = useState(
    () =>
      usable.find((item) => item.id === quote || item.name === quote)?.id ?? usable[0]?.id ?? '',
  );
  const [legs, setLegs] = useState<ConversionLeg[]>(() => [
    {
      currencyId:
        usable.find((i) => i.id !== targetId && i.name === 'Divine Orb')?.id ??
        usable.find((i) => i.id !== targetId && i.name === 'Exalted Orb')?.id ??
        usable.find((i) => i.id !== targetId)?.id ??
        usable[0]?.id ??
        '',
      quantity: 1,
    },
  ]);
  const target = usable.find((item) => item.id === targetId);
  const calculation = convertTotal(legs, usable, target);
  const now = Date.now();
  const stale =
    isStale(target, now) ||
    calculation.results.some((result) => result.converted != null && isStale(result.currency, now));
  const timestamp = calculation.results
    .filter((result) => result.converted != null)
    .map((result) => result.currency?.time ?? 0)
    .concat(target?.time ?? 0)
    .filter((time) => time > 0);
  const observedAt = timestamp.length ? Math.min(...timestamp) : 0;
  const updateLeg = (index: number, patch: Partial<ConversionLeg>) =>
    setLegs((current) => current.map((leg, i) => (i === index ? { ...leg, ...patch } : leg)));
  const first = calculation.results[0];
  const unitRate = first?.currency && target ? conversionRate(first.currency, target) : null;

  return (
    <section className="market-converter" aria-label="Currency converter">
      <header className="market-converter-heading">
        <div>
          <h2>Currency converter</h2>
          <p>Estimate value from cached market quotes.</p>
        </div>
      </header>
      <div className="market-converter-target">
        <CurrencySelect
          label="Target currency"
          value={targetId}
          currencies={usable}
          onChange={setTargetId}
        />
        <button
          type="button"
          className="market-converter-swap"
          aria-label="Swap first source and target"
          onClick={() => {
            if (!target) return;
            const currentFirst = legs[0]?.currencyId;
            setTargetId(currentFirst || target.id);
            setLegs((current) =>
              current.map((leg, index) => (index === 0 ? { ...leg, currencyId: target.id } : leg)),
            );
          }}
          disabled={!target || !legs.length}
        >
          Swap
        </button>
      </div>
      <div className="market-converter-legs" aria-label="Source amounts">
        <div className="market-converter-section-label">You have</div>
        {legs.map((leg, index) => {
          const result = calculation.results[index];
          return (
            <div className="market-converter-leg" key={index}>
              <CurrencySelect
                label={`Source currency ${index + 1}`}
                value={leg.currencyId}
                currencies={usable}
                onChange={(currencyId) => updateLeg(index, { currencyId })}
              />
              <label className="market-converter-field">
                <span>Amount</span>
                <input
                  aria-label={`Amount ${index + 1}`}
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isFinite(leg.quantity) ? leg.quantity : ''}
                  onChange={(event) =>
                    updateLeg(index, {
                      quantity: event.target.value === '' ? Number.NaN : Number(event.target.value),
                    })
                  }
                />
              </label>
              <div className="market-converter-line-result" aria-live="polite">
                <span>Value in {target?.name ?? 'target'}</span>
                <strong>
                  {result?.converted == null ? '—' : format(result.converted)} {target?.name ?? ''}
                </strong>
                {result?.reason && <small role="status">{result.reason}</small>}
              </div>
              {legs.length > 1 && (
                <button
                  className="market-converter-remove"
                  type="button"
                  onClick={() => setLegs((current) => current.filter((_, i) => i !== index))}
                  aria-label={`Remove source currency ${index + 1}`}
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        className="market-converter-add"
        type="button"
        onClick={() =>
          setLegs((current) => [...current, { currencyId: usable[0]?.id ?? '', quantity: 1 }])
        }
        disabled={!usable.length}
      >
        + Add source currency
      </button>
      <section className="market-converter-summary" aria-label="Conversion summary">
        <div>
          <span>Converted total{!calculation.complete ? ' · partial' : ''}</span>
          <strong>
            {calculation.total == null ? '—' : format(calculation.total)} {target?.name ?? ''}
          </strong>
          {!calculation.complete && (
            <small role="status">
              {calculation.pricedCount} of {legs.length} amounts priced. Unpriced rows are excluded.
            </small>
          )}
        </div>
        <div>
          <span>Current rate</span>
          <strong>
            {unitRate == null
              ? '—'
              : `1 ${first?.currency?.name} = ${format(unitRate)} ${target?.name}`}
          </strong>
          <small>poe.ninja estimate</small>
        </div>
        <div>
          <span>{stale ? 'Quote may be stale' : 'Quote updated'}</span>
          <strong>
            {observedAt ? new Date(observedAt).toLocaleString() : 'Timestamp unavailable'}
          </strong>
          {stale && <small>One or more quotes are over two hours old or lack a timestamp.</small>}
        </div>
      </section>
      {target && first?.currency && unitRate != null && (
        <div className="market-converter-equivalents" aria-label="Common equivalent values">
          <h3>Common equivalent values</h3>
          <div>
            {[1, 10, 100].map((amount) => (
              <span key={amount}>
                <b>
                  {format(amount / unitRate)} {first.currency?.name} = {amount} {target.name}
                </b>
              </span>
            ))}
          </div>
        </div>
      )}
      {target && (
        <div className="market-converter-target-art">
          <span>
            Target quote: {target.name} · {format(target.price)} {unitName(target.primary)} per item
          </span>
        </div>
      )}
    </section>
  );
}
