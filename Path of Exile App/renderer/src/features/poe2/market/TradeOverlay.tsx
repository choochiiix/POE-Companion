import { useEffect, useState } from 'react';
import { LiveTrade } from './LiveTrade';
import './market.css';

type Capture = { text: string; league: string; error?: string };

export function TradeOverlay() {
  const [capture, setCapture] = useState<(Capture & { revision: number })>();
  useEffect(() => window.companionTrade?.onItem((item) => {
    setCapture((old) => ({ ...item, revision: (old?.revision ?? 0) + 1 }));
    document.querySelector('.trade-overlay')?.scrollTo(0, 0);
  }), []);
  return (
    <main className="market trade-overlay">
      <header className="trade-overlay-bar">
        <strong>POE Companion</strong>
        <button onClick={() => window.companionTrade?.dismiss()}>Close · Esc</button>
      </header>
      {capture
        ? <LiveTrade key={capture.revision} league={capture.league} capture={capture.text} captureError={capture.error} />
        : <p role="status">Waiting for a copied equipment item.</p>}
    </main>
  );
}
