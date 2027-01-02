import { useEffect, useState } from 'react';
import { fetchJson } from '@/adapters/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowLeftRight, ArrowRight, ChevronDown, Coins, SearchIcon, Wifi } from '@/components/ui/icons';
import { format } from './shared';
import './trade-counter.css';

type Currency = { name: string; icon?: string; category: string; description?: string };
type Side = { name: string; amount: string };
const common = [
  'Divine Orb',
  'Exalted Orb',
  'Chaos Orb',
  'Vaal Orb',
  'Orb of Annulment',
  'Mirror of Kalandra',
  'Orb of Alchemy',
  'Regal Orb',
  'Orb of Transmutation',
  'Orb of Augmentation',
];
const priority = (name: string) => (common.includes(name) ? common.indexOf(name) : common.length);

function CurrencyIcon({ row }: { row?: Currency }) {
  return row?.icon ? <img src={row.icon} alt="" loading="lazy" /> : <Coins aria-hidden="true" />;
}

function CurrencyChoice({
  side,
  value,
  other,
  catalog,
  change,
}: {
  side: string;
  value: Side;
  other: string;
  catalog: Currency[];
  change: (next: Side) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, search] = useState('');
  const current = catalog.find((row) => row.name === value.name);
  const matches = catalog.filter(
    (row) =>
      row.name !== other &&
      (row.name + ' ' + row.category).toLowerCase().includes(query.toLowerCase().trim()),
  );
  function choose(name: string) {
    change({ name, amount: '' });
    setOpen(false);
  }
  return (
    <div className="trade-side">
      <span>{side}</span>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          search('');
        }}
      >
        <DialogTrigger asChild>
          <button
            type="button"
            className="trade-choice"
            aria-label={side + ' · ' + value.name}
            title={current?.description}
            disabled={!catalog.length}
          >
            <span className="trade-emblem">
              <CurrencyIcon row={current} />
            </span>
            <strong>
              {value.name} <ChevronDown aria-hidden="true" size={16} />
            </strong>
          </button>
        </DialogTrigger>
        <DialogContent className="market-currency-dialog" aria-describedby={undefined}>
          <DialogTitle>{side}</DialogTitle>
          <div className="trade-find">
            <SearchIcon size={16} />
            <input
              type="search"
              aria-label="Find currency"
              placeholder="Currency or category"
              value={query}
              onChange={(event) => search(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && matches.length && !event.nativeEvent.isComposing)
                  choose(matches[0].name);
              }}
            />
          </div>
          <div className="trade-currencies">
            {matches.map((row) => (
              <button
                key={row.name}
                type="button"
                aria-pressed={value.name === row.name}
                onClick={() => choose(row.name)}
              >
                <CurrencyIcon row={row} />
                <span>
                  <strong>{row.name}</strong>
                  <small>{row.category}</small>
                </span>
              </button>
            ))}
            {!matches.length && <p>No other currency matches this search.</p>}
          </div>
        </DialogContent>
      </Dialog>
      <input
        inputMode="numeric"
        aria-label={side + ' quantity'}
        placeholder="Amount"
        value={value.amount}
        onChange={(e) => change({ ...value, amount: e.target.value })}
      />
    </div>
  );
}

// Derive all examples from whole input quantities, never the rounded unit rates.
function TradeSizes({ give, get, catalog, onSelect }: {
  give: Side;
  get: Side;
  catalog: Currency[];
  onSelect: (give: number, receive: number) => void;
}) {
  const left = Number(give.amount);
  const right = Number(get.amount);
  let divisor = left;
  let remainder = right;
  while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
  const from = catalog.find(row => row.name === give.name);
  const to = catalog.find(row => row.name === get.name);
  return <section className="trade-sizes" aria-label="Whole-orb trade sizes">
    <header><h3>Whole-orb trades</h3><span>Choose a size at the same rate</span></header>
    <div>
      {[1, 2, 5, 10].map(factor => {
        const offer = left / divisor * factor;
        const receive = right / divisor * factor;
        if (!Number.isSafeInteger(offer) || !Number.isSafeInteger(receive)) return null;
        const selected = offer === left;
        return <button key={factor} type="button" aria-pressed={selected}
          aria-label={`Give ${offer} ${give.name} for ${receive} ${get.name}`}
          onClick={() => onSelect(offer, receive)}>
          <small>{factor === 1 ? 'Smallest' : factor + '\u00d7'}</small>
          <span><CurrencyIcon row={from}/>{offer.toLocaleString()}</span>
          <ArrowRight size={15} aria-hidden="true"/>
          <span><CurrencyIcon row={to}/>{receive.toLocaleString()}</span>
        </button>;
      })}
    </div>
  </section>;
}

export function TradeCounter({
  title,
  waiting,
  onConnect,
}: {
  title: string;
  waiting: boolean;
  onConnect: () => void;
}) {
  const [catalog, setCatalog] = useState<Currency[]>([]);
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [give, setGive] = useState<Side>({ name: common[0], amount: '1' });
  const [get, setGet] = useState<Side>({ name: common[1], amount: '' });
  useEffect(() => {
    let live = true;
    fail(false);
    fetchJson<{ currencies: Currency[] }>('/poe2/currency/catalog.json')
      .then(({ currencies }) => {
        if (!live) return;
        const rows = currencies.filter((row) => row.name && row.category);
        if (!rows.length) throw new Error();
        setCatalog(
          rows.sort((a, b) => priority(a.name) - priority(b.name) || a.name.localeCompare(b.name)),
        );
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const invalid = [give, get].some(
    ({ amount }) =>
      amount &&
      (!/^\d+$/.test(amount.trim()) || Number(amount) < 1 || !Number.isSafeInteger(Number(amount))),
  );
  const ready = give.amount && get.amount && !invalid;
  return (
    <div className="market-counter">
      <section className="market-start">
        <div>
          <h2>{title}</h2>
          <p>
            {waiting
              ? 'Waiting for league data from poe.ninja.'
              : 'Go online to update prices and trade history across the app. Saved prices stay available offline.'}
          </p>
        </div>
        {!waiting && (
          <Button onClick={onConnect}>
            <Wifi size={16} />
            Start price updates
          </Button>
        )}
      </section>
      <section className="trade-calculator" aria-label="Manual trade calculator">
        <h2>Check a trade</h2>
        <p>Use your own amounts to work out the price per orb.</p>
        {failed ? (
          <p role="alert">
            Currency list unavailable. <Button onClick={() => retry(attempt + 1)}>Retry</Button>
          </p>
        ) : (
          <div className="trade-pair">
            <CurrencyChoice
              side="You give"
              value={give}
              other={get.name}
              catalog={catalog}
              change={setGive}
            />
            <button
              className="trade-reverse"
              type="button"
              aria-label="Swap trade sides"
              title="Swap trade sides"
              onClick={() => {
                setGive(get);
                setGet(give);
              }}
            >
              <ArrowLeftRight size={19} />
            </button>
            <CurrencyChoice
              side="You receive"
              value={get}
              other={give.name}
              catalog={catalog}
              change={setGet}
            />
          </div>
        )}
        {!failed && (
          <output aria-live="polite">
            {invalid ? (
              'Enter positive whole quantities.'
            ) : ready ? (
              <>
                <strong>
                  1 {give.name} = {format(Number(get.amount) / Number(give.amount))} {get.name}
                </strong>
                <span>
                  1 {get.name} = {format(Number(give.amount) / Number(get.amount))} {give.name}
                </span>
              </>
            ) : (
              'Enter both quantities to see your exchange rate.'
            )}
          </output>
        )}
        {!failed && ready && <TradeSizes give={give} get={get} catalog={catalog}
          onSelect={(offer, receive) => {
            setGive({ ...give, amount: String(offer) });
            setGet({ ...get, amount: String(receive) });
          }}/>}

      </section>
    </div>
  );
}
