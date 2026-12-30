import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { TradeContextResult } from './trade-bridge';
import './market.css';
import './trade-overlay.css';

type Capture = { text: string; league: string; error?: string };

function LocalComparison({ text, league, error }: Capture) {
  const [context, setContext] = useState<TradeContextResult>();
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('Exalted Orb');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    void window.companionTrade
      ?.getActiveContext()
      .then((value) => {
        if (active) setContext(value);
      })
      .catch(() => {
        if (active) setContext({ available: false });
      });
    return () => {
      active = false;
    };
  }, []);

  async function compare() {
    const bridge = window.companionTrade;
    if (!text || !bridge) return;
    // A different character may have been selected since the item was captured.
    const fresh = await bridge.getActiveContext().catch(() => ({ available: false as const }));
    setContext(fresh);
    if (!fresh.available) {
      setMessage('Select an active character in the main window to compare this item.');
      return;
    }
    setMessage('');
    bridge.compareLocally({
      text,
      league,
      context: { characterName: fresh.characterName, revision: fresh.revision },
      ...(amount.trim() ? { manualOffer: { amount: amount.trim(), currency } } : {}),
    });
  }

  async function copy() {
    const price = amount.trim() ? amount.trim() + ' ' + currency : '(not entered)';
    try {
      await navigator.clipboard.writeText(
        ['Path of Exile 2 · ' + league, 'Manual offer: ' + price, '', text].join('\n'),
      );
      setMessage('Item and price copied.');
    } catch {
      setMessage('Clipboard access is unavailable. Select and copy the item text manually.');
    }
  }

  if (error || !text) return <p role="alert">{error || 'No equipment text available.'}</p>;
  return (
    <section aria-label="Local item comparison">
      <p>
        Active character:{' '}
        {context?.available ? context.characterName : context ? 'Unavailable' : 'Checking…'}
      </p>
      <pre>{text}</pre>
      <div className="trade-overlay-fields">
        <label>
          Manual asking price
          <input
            value={amount}
            inputMode="decimal"
            maxLength={30}
            placeholder="Optional"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Offer currency
          <input
            value={currency}
            maxLength={60}
            onChange={(event) => setCurrency(event.target.value)}
          />
        </label>
      </div>
      <div className="trade-overlay-actions">
        <Button onClick={() => void compare()}>Compare locally</Button>
        <Button variant="outline" onClick={() => void copy()}>
          Copy item and price
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export function TradeOverlay() {
  const [capture, setCapture] = useState<Capture & { revision: number }>();
  useEffect(
    () =>
      window.companionTrade?.onItem((item) => {
        setCapture((old) => ({ ...item, revision: (old?.revision ?? 0) + 1 }));
        document.querySelector('.trade-overlay')?.scrollTo(0, 0);
      }),
    [],
  );
  return (
    <main className="market trade-overlay">
      <header className="trade-overlay-bar">
        <strong>Compare equipment</strong>
        <button onClick={() => window.companionTrade?.dismiss()}>Close · Esc</button>
      </header>
      {capture ? (
        <LocalComparison key={capture.revision} {...capture} />
      ) : (
        <p role="status">Waiting for a copied equipment item.</p>
      )}
    </main>
  );
}
